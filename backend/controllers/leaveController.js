const { pool } = require('../config/db');
const {
  isValidYMD,
  calculateInclusiveDays,
  enumerateDatesInclusive,
} = require('../utils/dateHelpers');
const {
  LEAVE_TYPES,
  getUserLeaveBalance,
  validateLeaveEligibility,
} = require('../utils/leavePolicy');

/**
 * GET /api/leaves/balance?user_id= (Staff: own balance | Admin: own or specified user_id)
 */
async function getLeaveBalance(req, res) {
  try {
    const hasUserIdQuery = req.query.user_id !== undefined && String(req.query.user_id).trim() !== '';
    const requestedUserId = hasUserIdQuery ? Number(req.query.user_id) : req.user.user_id;
    if (hasUserIdQuery && (!Number.isInteger(requestedUserId) || requestedUserId <= 0)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid user ID.',
      });
    }
    if (req.user.role !== 'admin' && requestedUserId !== req.user.user_id) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You can only view your own leave balance.',
      });
    }

    const year = req.query.year ? Number(req.query.year) : new Date().getFullYear();
    const balance = await getUserLeaveBalance(pool, requestedUserId, year);
    if (!balance) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    return res.json({ success: true, data: balance });
  } catch (err) {
    console.error('Get leave balance error:', err);
    return res.status(500).json({ success: false, message: 'Failed to calculate leave balance.' });
  }
}

/**
 * POST /api/leaves (Staff/Admin)
 * Validates Nepal Labour Act gender eligibility, remaining balance, and medical note flag.
 */
async function applyLeave(req, res) {
  try {
    const leaveType = String(req.body.leave_type || '').trim();
    const startDate = String(req.body.start_date || '').trim();
    const endDate = String(req.body.end_date || '').trim();
    const reason = String(req.body.reason || '').trim();

    const errors = {};
    if (!LEAVE_TYPES.includes(leaveType)) {
      errors.leave_type = 'Please select a valid Nepal Labour Act leave type.';
    }
    if (!isValidYMD(startDate)) {
      errors.start_date = 'Please select a valid start date.';
    }
    if (!isValidYMD(endDate)) {
      errors.end_date = 'Please select a valid end date.';
    } else if (isValidYMD(startDate) && endDate < startDate) {
      errors.end_date = 'End date cannot be earlier than start date.';
    }
    if (!reason) {
      errors.reason = 'Please provide a reason for your leave request.';
    } else if (reason.length < 5) {
      errors.reason = 'Reason must be at least 5 characters.';
    }

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Please correct the highlighted fields.',
        errors,
      });
    }

    const totalDays = calculateInclusiveDays(startDate, endDate);
    const maxAllowedSpan = leaveType === 'Maternity' ? 98 : 60;
    if (totalDays > maxAllowedSpan) {
      return res.status(400).json({
        success: false,
        message: `A single ${leaveType} leave request cannot exceed ${maxAllowedSpan} days.`,
        errors: { end_date: `Maximum ${maxAllowedSpan} days per request.` },
      });
    }

    // Check overlapping pending/approved leaves
    const [overlaps] = await pool.execute(
      `SELECT leave_id, start_date, end_date, status
       FROM leaves
       WHERE user_id = ?
         AND status IN ('Pending', 'Approved')
         AND start_date <= ?
         AND end_date >= ?
       LIMIT 1`,
      [req.user.user_id, endDate, startDate]
    );

    if (overlaps.length > 0) {
      return res.status(409).json({
        success: false,
        message: `You already have a ${overlaps[0].status.toLowerCase()} leave overlapping ${overlaps[0].start_date} to ${overlaps[0].end_date}.`,
      });
    }

    // Nepal Labour Act eligibility & balance validation
    const targetYear = Number(startDate.slice(0, 4));
    const balanceInfo = await getUserLeaveBalance(pool, req.user.user_id, targetYear);
    const eligibility = validateLeaveEligibility({
      leaveType,
      totalDays,
      gender: balanceInfo.user.gender,
      balanceMap: balanceInfo.balances,
    });

    if (!eligibility.ok) {
      return res.status(400).json({
        success: false,
        message: eligibility.message,
        errors: { leave_type: eligibility.message },
      });
    }

    const medicalNoteRequired = eligibility.medicalNoteRequired ? 1 : 0;

    const [result] = await pool.execute(
      `INSERT INTO leaves
        (user_id, leave_type, start_date, end_date, total_days, reason, medical_note_required, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending')`,
      [req.user.user_id, leaveType, startDate, endDate, totalDays, reason, medicalNoteRequired]
    );

    const [rows] = await pool.execute(
      'SELECT * FROM leaves WHERE leave_id = ? LIMIT 1',
      [result.insertId]
    );

    let msg = `${leaveType} leave request submitted for ${totalDays} day(s). Awaiting HR approval.`;
    if (medicalNoteRequired) {
      msg += ' Note: Medical certificate is required (Nepal Labour Act Sec. 44(2)).';
    }

    return res.status(201).json({
      success: true,
      message: msg,
      data: {
        ...rows[0],
        medical_note_required: Boolean(rows[0].medical_note_required),
      },
    });
  } catch (err) {
    console.error('Apply leave error:', err);
    return res.status(500).json({ success: false, message: 'Failed to submit leave request.' });
  }
}

async function getMyLeaves(req, res) {
  try {
    const [rows] = await pool.execute(
      `SELECT l.*, r.full_name AS reviewer_name
       FROM leaves l
       LEFT JOIN users r ON l.reviewed_by = r.user_id
       WHERE l.user_id = ?
       ORDER BY l.created_at DESC`,
      [req.user.user_id]
    );

    return res.json({
      success: true,
      data: rows.map((r) => ({ ...r, medical_note_required: Boolean(r.medical_note_required) })),
    });
  } catch (err) {
    console.error('Get my leaves error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load your leave requests.' });
  }
}

async function cancelLeave(req, res) {
  try {
    const leaveId = Number(req.params.id);
    if (!Number.isInteger(leaveId) || leaveId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid leave ID.' });
    }
    const [rows] = await pool.execute(
      'SELECT * FROM leaves WHERE leave_id = ? LIMIT 1',
      [leaveId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Leave request not found.' });
    }
    const leave = rows[0];
    if (leave.status !== 'Pending') {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: 'This leave request has already been processed.',
      });
    }
    if (leave.user_id !== req.user.user_id && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized to cancel this request.' });
    }
    if (leave.status !== 'Pending') {
      return res.status(400).json({
        success: false,
        message: 'Only pending leave requests can be cancelled.',
      });
    }

    await pool.execute('DELETE FROM leaves WHERE leave_id = ?', [leaveId]);
    return res.json({ success: true, message: 'Leave request cancelled.' });
  } catch (err) {
    console.error('Cancel leave error:', err);
    return res.status(500).json({ success: false, message: 'Failed to cancel leave request.' });
  }
}

async function listLeaves(req, res) {
  try {
    const { status = '', leave_type = '', dept_id = '' } = req.query;
    const conditions = [];
    const params = [];

    if (status && ['Pending', 'Approved', 'Rejected'].includes(status)) {
      conditions.push('l.status = ?');
      params.push(status);
    }
    if (leave_type && LEAVE_TYPES.includes(leave_type)) {
      conditions.push('l.leave_type = ?');
      params.push(leave_type);
    }
    if (dept_id) {
      conditions.push('u.dept_id = ?');
      params.push(Number(dept_id));
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [rows] = await pool.execute(
      `SELECT l.*, u.emp_code, u.full_name, u.gender, u.designation, d.dept_name,
              r.full_name AS reviewer_name
       FROM leaves l
       INNER JOIN users u ON l.user_id = u.user_id
       LEFT JOIN departments d ON u.dept_id = d.dept_id
       LEFT JOIN users r ON l.reviewed_by = r.user_id
       ${whereClause}
       ORDER BY FIELD(l.status, 'Pending', 'Approved', 'Rejected'), l.created_at DESC`,
      params
    );

    return res.json({
      success: true,
      data: rows.map((r) => ({ ...r, medical_note_required: Boolean(r.medical_note_required) })),
    });
  } catch (err) {
    console.error('List leaves error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load leave requests.' });
  }
}

async function reviewLeave(req, res) {
  const leaveId = Number(req.params.id);
  const newStatus = String(req.body.status || '').trim();

  if (!Number.isInteger(leaveId) || leaveId <= 0) {
    return res.status(400).json({
      success: false,
      message: 'Invalid leave ID.',
    });
  }

  if (!['Approved', 'Rejected'].includes(newStatus)) {
    return res.status(400).json({
      success: false,
      message: 'Status must be either Approved or Rejected.',
    });
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [rows] = await connection.execute(
      `SELECT l.*, u.full_name
       FROM leaves l
       INNER JOIN users u ON l.user_id = u.user_id
       WHERE l.leave_id = ? LIMIT 1 FOR UPDATE`,
      [leaveId]
    );

    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: 'Leave request not found.' });
    }

    const leave = rows[0];
    if (leave.status !== 'Pending') {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: 'This leave request has already been processed.',
      });
    }

    await connection.execute(
      'UPDATE leaves SET status = ?, reviewed_by = ? WHERE leave_id = ?',
      [newStatus, req.user.user_id, leaveId]
    );

    let syncedDatesCount = 0;
    if (newStatus === 'Approved') {
      const dates = enumerateDatesInclusive(leave.start_date, leave.end_date);
      for (const attDate of dates) {
        await connection.execute(
          `INSERT INTO attendance
            (user_id, att_date, check_in, check_out, check_in_lat, check_in_lng, distance_meters, work_hours, overtime_hours, status)
           VALUES (?, ?, NULL, NULL, NULL, NULL, NULL, 0.00, 0.00, 'On Leave')
           ON DUPLICATE KEY UPDATE
             check_in = NULL,
             check_out = NULL,
             check_in_lat = NULL,
             check_in_lng = NULL,
             distance_meters = NULL,
             work_hours = 0.00,
             overtime_hours = 0.00,
             status = 'On Leave'`,
          [leave.user_id, attDate]
        );
        syncedDatesCount += 1;
      }
    }

    await connection.commit();

    const [updated] = await pool.execute(
      `SELECT l.*, u.emp_code, u.full_name, u.gender, u.designation, d.dept_name,
              r.full_name AS reviewer_name
       FROM leaves l
       INNER JOIN users u ON l.user_id = u.user_id
       LEFT JOIN departments d ON u.dept_id = d.dept_id
       LEFT JOIN users r ON l.reviewed_by = r.user_id
       WHERE l.leave_id = ? LIMIT 1`,
      [leaveId]
    );

    const msg =
      newStatus === 'Approved'
        ? `Leave approved for ${leave.full_name}. Synced ${syncedDatesCount} 'On Leave' attendance row(s).`
        : `Leave request rejected for ${leave.full_name}.`;

    return res.json({
      success: true,
      message: msg,
      data: { ...updated[0], medical_note_required: Boolean(updated[0].medical_note_required) },
    });
  } catch (err) {
    await connection.rollback();
    console.error('Review leave error:', err);
    return res.status(500).json({ success: false, message: 'Failed to process leave decision.' });
  } finally {
    connection.release();
  }
}

module.exports = {
  getLeaveBalance,
  applyLeave,
  getMyLeaves,
  cancelLeave,
  listLeaves,
  reviewLeave,
};
