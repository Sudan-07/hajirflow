const { pool } = require('../config/db');
const {
  evaluateGeofence,
  classifyCheckInStatus,
  calculateCheckOutMetrics,
} = require('../utils/haversine');
const {
  getNepalNow,
  isWithinOfficeHours,
  isValidYMD,
  isValidYearMonth,
  getMonthDateRange,
} = require('../utils/dateHelpers');

async function getActiveOfficeSetting() {
  const [rows] = await pool.execute(
    'SELECT * FROM office_settings ORDER BY setting_id ASC LIMIT 1'
  );
  if (rows.length === 0) return null;
  return rows[0];
}

/**
 * POST /api/attendance/check-in (Staff/Admin)
 * Validates GPS location via Haversine formula and classifies Present vs Late.
 */
async function checkIn(req, res) {
  try {
    const userLat = Number(req.body.latitude);
    const userLng = Number(req.body.longitude);

    if (!Number.isFinite(userLat) || !Number.isFinite(userLng)) {
      return res.status(400).json({
        success: false,
        message: 'Valid GPS coordinates (latitude and longitude) are required to check in.',
      });
    }

    const office = await getActiveOfficeSetting();
    if (!office) {
      return res.status(500).json({
        success: false,
        message: 'Office geofence settings are not configured. Please contact Admin.',
      });
    }

    // Strict Office-Hours Check (Asia/Kathmandu) — enforced for ALL roles (Staff & Admin)
    const nepalNow = getNepalNow();
    const hoursCheck = isWithinOfficeHours(
      nepalNow.totalSeconds,
      office.shift_start,
      office.shift_end
    );
    if (!hoursCheck.valid) {
      return res.status(500).json({
        success: false,
        message: 'Office shift start/end hours are not properly configured. Please contact Admin.',
      });
    }
    if (!hoursCheck.allowed) {
      return res.status(403).json({
        success: false,
        message: `Check-in is only allowed during office hours (${hoursCheck.startFormatted} - ${hoursCheck.endFormatted}).`,
      });
    }

    // Core Algorithm #1: Haversine Geofence Validation
    const geofence = evaluateGeofence({
      officeLat: office.latitude,
      officeLng: office.longitude,
      userLat,
      userLng,
      allowedRadiusMeters: office.allowed_radius_meters,
    });

    if (!geofence.allowed) {
      return res.status(400).json({
        success: false,
        message: geofence.message,
        data: {
          distance_meters: geofence.distanceMeters,
          allowed_radius_meters: geofence.allowedRadiusMeters,
        },
      });
    }

    const todayStr = nepalNow.ymd;
    const nowSQL = nepalNow.sqlDateTime;

    const [existing] = await pool.execute(
      'SELECT * FROM attendance WHERE user_id = ? AND att_date = ? LIMIT 1',
      [req.user.user_id, todayStr]
    );

    if (existing.length > 0) {
      if (existing[0].status === 'On Leave') {
        return res.status(400).json({
          success: false,
          message: 'You are marked On Leave for today and cannot check in.',
        });
      }
      if (existing[0].check_in) {
        return res.status(400).json({
          success: false,
          message: 'You have already checked in today.',
          data: existing[0],
        });
      }
    }

    // Automatic check-in status classification: Present vs Late (Asia/Kathmandu time)
    const status = classifyCheckInStatus(nowSQL, office.shift_start, office.grace_minutes);

    if (existing.length > 0) {
      await pool.execute(
        `UPDATE attendance
         SET check_in = ?, check_in_lat = ?, check_in_lng = ?, distance_meters = ?, status = ?
         WHERE attendance_id = ?`,
        [nowSQL, userLat, userLng, geofence.distanceMeters, status, existing[0].attendance_id]
      );
    } else {
      await pool.execute(
        `INSERT INTO attendance
          (user_id, att_date, check_in, check_in_lat, check_in_lng, distance_meters, work_hours, overtime_hours, status)
         VALUES (?, ?, ?, ?, ?, ?, 0.00, 0.00, ?)`,
        [req.user.user_id, todayStr, nowSQL, userLat, userLng, geofence.distanceMeters, status]
      );
    }

    const [rows] = await pool.execute(
      'SELECT * FROM attendance WHERE user_id = ? AND att_date = ? LIMIT 1',
      [req.user.user_id, todayStr]
    );

    return res.status(201).json({
      success: true,
      message: `Checked in successfully as ${status}! (${Math.round(geofence.distanceMeters)}m from office)`,
      data: {
        ...rows[0],
        distance_meters: Number(rows[0].distance_meters) || 0,
        work_hours: Number(rows[0].work_hours) || 0,
        overtime_hours: Number(rows[0].overtime_hours) || 0,
      },
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        message: 'You have already checked in today.',
      });
    }
    console.error('Check-in error:', err);
    return res.status(500).json({ success: false, message: 'Failed to process check-in.' });
  }
}

/**
 * POST /api/attendance/check-out (Staff/Admin)
 * Computes work_hours, Half-Day reclassification (< 4 hrs), and overtime_hours (> 8 hrs).
 */
async function checkOut(req, res) {
  try {
    const nepalNow = getNepalNow();
    const todayStr = nepalNow.ymd;
    const nowSQL = nepalNow.sqlDateTime;

    const [rows] = await pool.execute(
      'SELECT * FROM attendance WHERE user_id = ? AND att_date = ? LIMIT 1',
      [req.user.user_id, todayStr]
    );

    if (rows.length === 0 || !rows[0].check_in) {
      return res.status(400).json({
        success: false,
        message: 'No check-in record found for today. Please check in first.',
      });
    }

    const record = rows[0];
    if (record.check_out) {
      return res.status(400).json({
        success: false,
        message: 'You have already checked out today.',
        data: record,
      });
    }

    const metrics = calculateCheckOutMetrics(record.check_in, nowSQL, record.status);

    await pool.execute(
      `UPDATE attendance
       SET check_out = ?, work_hours = ?, overtime_hours = ?, status = ?
       WHERE attendance_id = ?`,
      [nowSQL, metrics.workHours, metrics.overtimeHours, metrics.status, record.attendance_id]
    );

    const [updated] = await pool.execute(
      'SELECT * FROM attendance WHERE attendance_id = ? LIMIT 1',
      [record.attendance_id]
    );

    let msg = `Checked out successfully! Total work hours: ${metrics.workHours.toFixed(2)} hrs.`;
    if (metrics.status === 'Half-Day') {
      msg += ' Status updated to Half-Day (worked less than 4 hours).';
    } else if (metrics.overtimeHours > 0) {
      msg += ` Overtime logged: ${metrics.overtimeHours.toFixed(2)} hrs.`;
    }

    return res.json({
      success: true,
      message: msg,
      data: {
        ...updated[0],
        distance_meters: updated[0].distance_meters !== null ? Number(updated[0].distance_meters) : null,
        work_hours: Number(updated[0].work_hours) || 0,
        overtime_hours: Number(updated[0].overtime_hours) || 0,
      },
    });
  } catch (err) {
    console.error('Check-out error:', err);
    return res.status(500).json({ success: false, message: 'Failed to process check-out.' });
  }
}

/**
 * GET /api/attendance/today
 */
async function getMyTodayStatus(req, res) {
  try {
    const todayStr = getNepalNow().ymd;
    const [rows] = await pool.execute(
      'SELECT * FROM attendance WHERE user_id = ? AND att_date = ? LIMIT 1',
      [req.user.user_id, todayStr]
    );
    const office = await getActiveOfficeSetting();

    return res.json({
      success: true,
      data: {
        date: todayStr,
        record: rows[0]
          ? {
              ...rows[0],
              distance_meters: rows[0].distance_meters !== null ? Number(rows[0].distance_meters) : null,
              work_hours: Number(rows[0].work_hours) || 0,
              overtime_hours: Number(rows[0].overtime_hours) || 0,
            }
          : null,
        office: office
          ? {
              ...office,
              latitude: Number(office.latitude),
              longitude: Number(office.longitude),
              allowed_radius_meters: Number(office.allowed_radius_meters),
              grace_minutes: Number(office.grace_minutes),
            }
          : null,
      },
    });
  } catch (err) {
    console.error('Get today status error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load today status.' });
  }
}

/**
 * GET /api/attendance/my?month=YYYY-MM
 */
async function getMyAttendance(req, res) {
  try {
    const month = String(req.query.month || '').trim();
    const params = [req.user.user_id];
    let dateFilter = '';

    if (month && isValidYearMonth(month)) {
      const { startDate, endDate } = getMonthDateRange(month);
      dateFilter = 'AND att_date BETWEEN ? AND ?';
      params.push(startDate, endDate);
    }

    const [rows] = await pool.execute(
      `SELECT * FROM attendance
       WHERE user_id = ? ${dateFilter}
       ORDER BY att_date DESC`,
      params
    );

    const formatted = rows.map((r) => ({
      ...r,
      distance_meters: r.distance_meters !== null ? Number(r.distance_meters) : null,
      work_hours: Number(r.work_hours) || 0,
      overtime_hours: Number(r.overtime_hours) || 0,
    }));

    const summary = {
      present: 0,
      late: 0,
      halfDay: 0,
      absent: 0,
      onLeave: 0,
      totalWorkHours: 0,
      totalOvertimeHours: 0,
    };

    for (const r of formatted) {
      if (r.status === 'Present') summary.present += 1;
      else if (r.status === 'Late') summary.late += 1;
      else if (r.status === 'Half-Day') summary.halfDay += 1;
      else if (r.status === 'Absent') summary.absent += 1;
      else if (r.status === 'On Leave') summary.onLeave += 1;
      summary.totalWorkHours += r.work_hours;
      summary.totalOvertimeHours += r.overtime_hours;
    }

    summary.totalWorkHours = Math.round(summary.totalWorkHours * 100) / 100;
    summary.totalOvertimeHours = Math.round(summary.totalOvertimeHours * 100) / 100;

    return res.json({ success: true, data: { records: formatted, summary } });
  } catch (err) {
    console.error('Get my attendance error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load attendance history.' });
  }
}

/**
 * Helper to build WHERE conditions for admin attendance list & CSV export.
 */
function buildAdminAttendanceFilters(query) {
  const { date = '', dept_id = '', status = '', search = '', month = '' } = query;
  const conditions = [];
  const params = [];

  if (date && isValidYMD(date)) {
    conditions.push('a.att_date = ?');
    params.push(date);
  } else if (month && isValidYearMonth(month)) {
    const { startDate, endDate } = getMonthDateRange(month);
    conditions.push('a.att_date BETWEEN ? AND ?');
    params.push(startDate, endDate);
  }
  if (dept_id) {
    conditions.push('u.dept_id = ?');
    params.push(Number(dept_id));
  }
  if (status && ['Present', 'Late', 'Half-Day', 'Absent', 'On Leave'].includes(status)) {
    conditions.push('a.status = ?');
    params.push(status);
  }
  if (search.trim()) {
    const like = `%${search.trim()}%`;
    conditions.push('(u.full_name LIKE ? OR u.emp_code LIKE ?)');
    params.push(like, like);
  }

  return {
    whereClause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
  };
}

/**
 * GET /api/attendance (Admin)
 */
async function listAttendance(req, res) {
  try {
    const { whereClause, params } = buildAdminAttendanceFilters(req.query);

    const [rows] = await pool.execute(
      `SELECT a.*, u.emp_code, u.full_name, u.designation, u.dept_id, d.dept_name
       FROM attendance a
       INNER JOIN users u ON a.user_id = u.user_id
       LEFT JOIN departments d ON u.dept_id = d.dept_id
       ${whereClause}
       ORDER BY a.att_date DESC, u.emp_code ASC
       LIMIT 500`,
      params
    );

    const data = rows.map((r) => ({
      ...r,
      distance_meters: r.distance_meters !== null ? Number(r.distance_meters) : null,
      work_hours: Number(r.work_hours) || 0,
      overtime_hours: Number(r.overtime_hours) || 0,
    }));

    return res.json({ success: true, data });
  } catch (err) {
    console.error('List attendance error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load attendance logs.' });
  }
}

/**
 * POST /api/attendance/manual (Admin)
 * Allows Admin to manually mark or override a staff member's attendance.
 */
async function manualOverride(req, res) {
  try {
    const userId = Number(req.body.user_id);
    const attDate = String(req.body.att_date || '').trim();
    const status = String(req.body.status || '').trim();
    const checkInTime = String(req.body.check_in_time || '').trim(); // HH:MM
    const checkOutTime = String(req.body.check_out_time || '').trim(); // HH:MM

    const validStatuses = ['Present', 'Late', 'Half-Day', 'Absent', 'On Leave'];
    const errors = {};
    if (!Number.isInteger(userId) || userId <= 0) errors.user_id = 'Please select a staff member.';
    if (!isValidYMD(attDate)) errors.att_date = 'Please select a valid date.';
    if (!validStatuses.includes(status)) errors.status = 'Please choose a valid status.';

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Please correct the highlighted fields.',
        errors,
      });
    }

    let checkInSQL = null;
    let checkOutSQL = null;
    let workHours = 0;
    let overtimeHours = 0;

    if (['Present', 'Late', 'Half-Day'].includes(status)) {
      if (checkInTime && /^\d{2}:\d{2}(:\d{2})?$/.test(checkInTime)) {
        const t = checkInTime.length === 5 ? `${checkInTime}:00` : checkInTime;
        checkInSQL = `${attDate} ${t}`;
      }
      if (checkOutTime && /^\d{2}:\d{2}(:\d{2})?$/.test(checkOutTime)) {
        const t = checkOutTime.length === 5 ? `${checkOutTime}:00` : checkOutTime;
        checkOutSQL = `${attDate} ${t}`;
      }
      if (checkInSQL && checkOutSQL) {
        try {
          const metrics = calculateCheckOutMetrics(checkInSQL, checkOutSQL, status);
          workHours = metrics.workHours;
          overtimeHours = metrics.overtimeHours;
        } catch (metricErr) {
          return res.status(400).json({
            success: false,
            message: metricErr.message || 'Invalid check-in or check-out time.',
          });
        }
      }
    }

    await pool.execute(
      `INSERT INTO attendance
        (user_id, att_date, check_in, check_out, work_hours, overtime_hours, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         check_in = VALUES(check_in),
         check_out = VALUES(check_out),
         work_hours = VALUES(work_hours),
         overtime_hours = VALUES(overtime_hours),
         status = VALUES(status)`,
      [userId, attDate, checkInSQL, checkOutSQL, workHours, overtimeHours, status]
    );

    const [rows] = await pool.execute(
      `SELECT a.*, u.emp_code, u.full_name, d.dept_name
       FROM attendance a
       INNER JOIN users u ON a.user_id = u.user_id
       LEFT JOIN departments d ON u.dept_id = d.dept_id
       WHERE a.user_id = ? AND a.att_date = ? LIMIT 1`,
      [userId, attDate]
    );

    return res.json({
      success: true,
      message: `Attendance updated to ${status} for ${rows[0].full_name} on ${attDate}.`,
      data: rows[0],
    });
  } catch (err) {
    if (err.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).json({
        success: false,
        message: 'Selected staff member does not exist.',
        errors: { user_id: 'Selected staff member does not exist.' },
      });
    }
    console.error('Manual attendance override error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to update attendance record.',
    });
  }
}

/**
 * GET /api/attendance/export (Admin)
 * Streams CSV report matching active filters.
 */
async function exportAttendanceCSV(req, res) {
  try {
    const rawDate = req.query.date !== undefined ? String(req.query.date).trim() : '';
    const rawMonth = req.query.month !== undefined ? String(req.query.month).trim() : '';

    if (rawDate && !isValidYMD(rawDate)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid date filter format. Expected YYYY-MM-DD.',
      });
    }
    if (rawMonth && !isValidYearMonth(rawMonth)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid month filter format. Expected YYYY-MM.',
      });
    }

    const { whereClause, params } = buildAdminAttendanceFilters(req.query);

    const [rows] = await pool.execute(
      `SELECT a.att_date, u.emp_code, u.full_name, COALESCE(d.dept_name, 'Unassigned') AS dept_name,
              a.check_in, a.check_out, a.distance_meters, a.work_hours, a.overtime_hours, a.status
       FROM attendance a
       INNER JOIN users u ON a.user_id = u.user_id
       LEFT JOIN departments d ON u.dept_id = d.dept_id
       ${whereClause}
       ORDER BY a.att_date DESC, u.emp_code ASC`,
      params
    );

    const csvEscape = (val) => {
      if (val === null || val === undefined) return '';
      let str = String(val);
      // Prevent CSV/Excel formula injection on non-numeric strings
      if (typeof val !== 'number' && /^[=+\-@\t\r]/.test(str)) {
        str = `'${str}`;
      }
      if (/[",\n\r]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const headers = [
      'Date',
      'Employee Code',
      'Full Name',
      'Department',
      'Check In',
      'Check Out',
      'GPS Distance (m)',
      'Work Hours',
      'Overtime Hours',
      'Status',
    ];

    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(
        [
          r.att_date,
          r.emp_code,
          r.full_name,
          r.dept_name,
          r.check_in || '',
          r.check_out || '',
          r.distance_meters !== null ? r.distance_meters : '',
          r.work_hours,
          r.overtime_hours,
          r.status,
        ]
          .map(csvEscape)
          .join(',')
      );
    }

    const csvContent = lines.join('\r\n');
    const safeSuffix = rawDate || rawMonth || 'all';
    const filename = `hajirflow-attendance-${safeSuffix}.csv`;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(csvContent);
  } catch (err) {
    console.error('Export CSV error:', err);
    return res.status(500).json({ success: false, message: 'Failed to export CSV report.' });
  }
}

module.exports = {
  checkIn,
  checkOut,
  getMyTodayStatus,
  getMyAttendance,
  listAttendance,
  manualOverride,
  exportAttendanceCSV,
};
