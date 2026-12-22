const { pool } = require('../config/db');
const { formatDateYMD, formatYearMonth, getMonthDateRange } = require('../utils/dateHelpers');

/**
 * GET /api/dashboard/admin (Admin)
 * Returns KPI stats, department-wise staff & today's attendance bar chart data,
 * and recent attendance table.
 */
async function getAdminDashboard(req, res) {
  try {
    const today = new Date();
    const todayStr = formatDateYMD(today);
    const currentMonth = formatYearMonth(today);

    // 1. Total active staff
    const [staffCountRows] = await pool.execute(
      `SELECT COUNT(*) AS total_active_staff
       FROM users
       WHERE status = 'active' AND role = 'staff'`
    );
    const totalActiveStaff = Number(staffCountRows[0].total_active_staff) || 0;

    // 2. Today's Present / Late / On Leave breakdown
    const [todayRows] = await pool.execute(
      `SELECT status, COUNT(*) AS cnt
       FROM attendance
       WHERE att_date = ?
       GROUP BY status`,
      [todayStr]
    );

    const todayBreakdown = { Present: 0, Late: 0, 'Half-Day': 0, Absent: 0, 'On Leave': 0 };
    for (const r of todayRows) {
      todayBreakdown[r.status] = Number(r.cnt) || 0;
    }
    const todayPresentOrLate = todayBreakdown.Present + todayBreakdown.Late + todayBreakdown['Half-Day'];

    // 3. Pending leaves count
    const [leaveCountRows] = await pool.execute(
      `SELECT COUNT(*) AS pending_leaves FROM leaves WHERE status = 'Pending'`
    );
    const pendingLeaves = Number(leaveCountRows[0].pending_leaves) || 0;

    // 4. Monthly Payroll Total (current month if generated, else most recent generated month)
    let payrollMonth = currentMonth;
    let [payrollSumRows] = await pool.execute(
      `SELECT COALESCE(SUM(net_salary), 0) AS total_payroll, COUNT(*) AS payroll_count
       FROM payrolls WHERE pay_month = ?`,
      [currentMonth]
    );

    if (Number(payrollSumRows[0].payroll_count) === 0) {
      const [latestMonthRows] = await pool.execute(
        'SELECT pay_month FROM payrolls ORDER BY pay_month DESC LIMIT 1'
      );
      if (latestMonthRows.length > 0) {
        payrollMonth = latestMonthRows[0].pay_month;
        [payrollSumRows] = await pool.execute(
          `SELECT COALESCE(SUM(net_salary), 0) AS total_payroll, COUNT(*) AS payroll_count
           FROM payrolls WHERE pay_month = ?`,
          [payrollMonth]
        );
      }
    }
    const monthlyPayrollTotal = Number(payrollSumRows[0].total_payroll) || 0;

    // 5. Department-wise Staff & Today's Attendance chart data
    const [deptChartRows] = await pool.execute(
      `SELECT d.dept_id, d.dept_name,
              COUNT(DISTINCT CASE WHEN u.status = 'active' AND u.role = 'staff' THEN u.user_id END) AS total_staff,
              COUNT(DISTINCT CASE WHEN a.status IN ('Present', 'Half-Day') THEN a.user_id END) AS present_today,
              COUNT(DISTINCT CASE WHEN a.status = 'Late' THEN a.user_id END) AS late_today,
              COUNT(DISTINCT CASE WHEN a.status = 'On Leave' THEN a.user_id END) AS on_leave_today
       FROM departments d
       LEFT JOIN users u ON d.dept_id = u.dept_id
       LEFT JOIN attendance a ON u.user_id = a.user_id AND a.att_date = ?
       GROUP BY d.dept_id, d.dept_name
       ORDER BY d.dept_name ASC`,
      [todayStr]
    );

    const departmentChart = deptChartRows.map((r) => ({
      dept_name: r.dept_name,
      total_staff: Number(r.total_staff) || 0,
      present_today: Number(r.present_today) || 0,
      late_today: Number(r.late_today) || 0,
      on_leave_today: Number(r.on_leave_today) || 0,
      attended_today: (Number(r.present_today) || 0) + (Number(r.late_today) || 0),
    }));

    // 6. Recent Attendance table (last 10 entries)
    const [recentRows] = await pool.execute(
      `SELECT a.attendance_id, a.att_date, a.check_in, a.check_out, a.distance_meters,
              a.work_hours, a.overtime_hours, a.status,
              u.emp_code, u.full_name, u.designation, d.dept_name
       FROM attendance a
       INNER JOIN users u ON a.user_id = u.user_id
       LEFT JOIN departments d ON u.dept_id = d.dept_id
       ORDER BY a.att_date DESC, a.check_in DESC
       LIMIT 10`
    );

    const recentAttendance = recentRows.map((r) => ({
      ...r,
      distance_meters: r.distance_meters !== null ? Number(r.distance_meters) : null,
      work_hours: Number(r.work_hours) || 0,
      overtime_hours: Number(r.overtime_hours) || 0,
    }));

    return res.json({
      success: true,
      data: {
        today: todayStr,
        kpis: {
          totalActiveStaff,
          todayPresentOrLate,
          todayPresent: todayBreakdown.Present,
          todayLate: todayBreakdown.Late,
          todayOnLeave: todayBreakdown['On Leave'],
          pendingLeaves,
          monthlyPayrollTotal,
          payrollMonth,
        },
        departmentChart,
        recentAttendance,
      },
    });
  } catch (err) {
    console.error('Admin dashboard error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load dashboard data.' });
  }
}

/**
 * GET /api/dashboard/staff (Staff/Admin)
 * Returns personal today status, geofence office settings, current month summary,
 * pending leaves, and latest payslip.
 */
async function getStaffDashboard(req, res) {
  try {
    const today = new Date();
    const todayStr = formatDateYMD(today);
    const currentMonth = formatYearMonth(today);
    const { startDate, endDate } = getMonthDateRange(currentMonth);

    const [todayRows] = await pool.execute(
      'SELECT * FROM attendance WHERE user_id = ? AND att_date = ? LIMIT 1',
      [req.user.user_id, todayStr]
    );

    const [officeRows] = await pool.execute(
      'SELECT * FROM office_settings ORDER BY setting_id ASC LIMIT 1'
    );

    const [monthAttRows] = await pool.execute(
      `SELECT status, COUNT(*) AS cnt, COALESCE(SUM(work_hours), 0) AS work_hrs,
              COALESCE(SUM(overtime_hours), 0) AS ot_hrs
       FROM attendance
       WHERE user_id = ? AND att_date BETWEEN ? AND ?
       GROUP BY status`,
      [req.user.user_id, startDate, endDate]
    );

    const monthSummary = {
      present: 0,
      late: 0,
      halfDay: 0,
      onLeave: 0,
      totalWorkHours: 0,
      totalOvertimeHours: 0,
    };

    for (const r of monthAttRows) {
      if (r.status === 'Present') monthSummary.present = Number(r.cnt) || 0;
      else if (r.status === 'Late') monthSummary.late = Number(r.cnt) || 0;
      else if (r.status === 'Half-Day') monthSummary.halfDay = Number(r.cnt) || 0;
      else if (r.status === 'On Leave') monthSummary.onLeave = Number(r.cnt) || 0;
      monthSummary.totalWorkHours += Number(r.work_hrs) || 0;
      monthSummary.totalOvertimeHours += Number(r.ot_hrs) || 0;
    }
    monthSummary.totalWorkHours = Math.round(monthSummary.totalWorkHours * 100) / 100;
    monthSummary.totalOvertimeHours = Math.round(monthSummary.totalOvertimeHours * 100) / 100;

    const [pendingLeavesRows] = await pool.execute(
      `SELECT COUNT(*) AS cnt FROM leaves WHERE user_id = ? AND status = 'Pending'`,
      [req.user.user_id]
    );

    const [latestPayslipRows] = await pool.execute(
      `SELECT * FROM payrolls WHERE user_id = ? ORDER BY pay_month DESC, pay_period DESC LIMIT 1`,
      [req.user.user_id]
    );

    const [recentMyAtt] = await pool.execute(
      `SELECT * FROM attendance WHERE user_id = ? ORDER BY att_date DESC LIMIT 5`,
      [req.user.user_id]
    );

    return res.json({
      success: true,
      data: {
        today: todayStr,
        currentMonth,
        todayRecord: todayRows[0]
          ? {
              ...todayRows[0],
              distance_meters: todayRows[0].distance_meters !== null ? Number(todayRows[0].distance_meters) : null,
              work_hours: Number(todayRows[0].work_hours) || 0,
              overtime_hours: Number(todayRows[0].overtime_hours) || 0,
            }
          : null,
        office: officeRows[0]
          ? {
              ...officeRows[0],
              latitude: Number(officeRows[0].latitude),
              longitude: Number(officeRows[0].longitude),
              allowed_radius_meters: Number(officeRows[0].allowed_radius_meters),
              grace_minutes: Number(officeRows[0].grace_minutes),
            }
          : null,
        monthSummary,
        pendingLeavesCount: Number(pendingLeavesRows[0].cnt) || 0,
        latestPayslip: latestPayslipRows[0]
          ? {
              ...latestPayslipRows[0],
              net_salary: Number(latestPayslipRows[0].net_salary) || 0,
              basic_salary: Number(latestPayslipRows[0].basic_salary) || 0,
            }
          : null,
        recentAttendance: recentMyAtt.map((r) => ({
          ...r,
          distance_meters: r.distance_meters !== null ? Number(r.distance_meters) : null,
          work_hours: Number(r.work_hours) || 0,
          overtime_hours: Number(r.overtime_hours) || 0,
        })),
      },
    });
  } catch (err) {
    console.error('Staff dashboard error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load staff dashboard.' });
  }
}

module.exports = { getAdminDashboard, getStaffDashboard };
