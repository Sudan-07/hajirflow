const { pool } = require('../config/db');
const { getNepalTodayYMD, getMonthDateRange } = require('../utils/dateHelpers');

/**
 * GET /api/dashboard/admin (Admin)
 * Returns KPI stats (active role='staff' only), department-wise staff & today's
 * attendance/leave breakdown (using Nepal local date UTC+05:45), payroll total
 * across all semi-monthly periods for the month, and recent attendance table.
 */
async function getAdminDashboard(req, res) {
  try {
    const todayStr = getNepalTodayYMD();
    const currentMonth = todayStr.slice(0, 7);

    // 1. Total active staff (role='staff' only, excludes admin accounts)
    const [staffCountRows] = await pool.execute(
      `SELECT COUNT(*) AS total_active_staff
       FROM users
       WHERE status = 'active' AND role = 'staff'`
    );
    const totalActiveStaff = Number(staffCountRows[0].total_active_staff) || 0;

    // 2. Department-wise active staff + today's Present / Late / On Leave breakdown.
    //    - Filters strictly by u.status = 'active' AND u.role = 'staff'.
    //    - Computes "On Leave" from BOTH attendance.status = 'On Leave' AND approved leaves
    //      covering today's Nepal date (excluding anyone who actually checked in today).
    const [deptChartRows] = await pool.execute(
      `SELECT d.dept_id, d.dept_name,
              COUNT(DISTINCT u.user_id) AS total_staff,
              COUNT(DISTINCT CASE WHEN a.status IN ('Present', 'Half-Day') THEN u.user_id END) AS present_today,
              COUNT(DISTINCT CASE WHEN a.status = 'Late' THEN u.user_id END) AS late_today,
              COUNT(DISTINCT CASE
                WHEN (a.status = 'On Leave' OR lv.user_id IS NOT NULL)
                     AND (a.status IS NULL OR a.status = 'On Leave')
                THEN u.user_id
              END) AS on_leave_today
       FROM departments d
       LEFT JOIN users u
         ON d.dept_id = u.dept_id AND u.status = 'active' AND u.role = 'staff'
       LEFT JOIN attendance a
         ON u.user_id = a.user_id AND a.att_date = ?
       LEFT JOIN (
         SELECT DISTINCT user_id
         FROM leaves
         WHERE status = 'Approved' AND ? BETWEEN start_date AND end_date
       ) lv ON u.user_id = lv.user_id
       GROUP BY d.dept_id, d.dept_name
       ORDER BY d.dept_name ASC`,
      [todayStr, todayStr]
    );

    const departmentChart = deptChartRows.map((r) => {
      const totalStaff = Number(r.total_staff) || 0;
      const presentToday = Number(r.present_today) || 0;
      const lateToday = Number(r.late_today) || 0;
      const onLeaveToday = Number(r.on_leave_today) || 0;
      return {
        dept_id: r.dept_id,
        dept_name: r.dept_name,
        total_staff: totalStaff,
        present_today: presentToday,
        late_today: lateToday,
        on_leave_today: onLeaveToday,
        attended_today: presentToday + lateToday,
      };
    });

    // 3. Today's overall KPI breakdown (active role='staff' only, including unassigned dept staff)
    const [todayStaffAgg] = await pool.execute(
      `SELECT
          COUNT(DISTINCT CASE WHEN a.status = 'Present' THEN u.user_id END) AS present_count,
          COUNT(DISTINCT CASE WHEN a.status = 'Half-Day' THEN u.user_id END) AS half_day_count,
          COUNT(DISTINCT CASE WHEN a.status = 'Late' THEN u.user_id END) AS late_count,
          COUNT(DISTINCT CASE
            WHEN (a.status = 'On Leave' OR lv.user_id IS NOT NULL)
                 AND (a.status IS NULL OR a.status = 'On Leave')
            THEN u.user_id
          END) AS on_leave_count
       FROM users u
       LEFT JOIN attendance a
         ON u.user_id = a.user_id AND a.att_date = ?
       LEFT JOIN (
         SELECT DISTINCT user_id
         FROM leaves
         WHERE status = 'Approved' AND ? BETWEEN start_date AND end_date
       ) lv ON u.user_id = lv.user_id
       WHERE u.status = 'active' AND u.role = 'staff'`,
      [todayStr, todayStr]
    );

    const todayPresent =
      (Number(todayStaffAgg[0].present_count) || 0) +
      (Number(todayStaffAgg[0].half_day_count) || 0);
    const todayLate = Number(todayStaffAgg[0].late_count) || 0;
    const todayOnLeave = Number(todayStaffAgg[0].on_leave_count) || 0;
    const todayPresentOrLate = todayPresent + todayLate;

    // 4. Pending leaves count (active role='staff')
    const [leaveCountRows] = await pool.execute(
      `SELECT COUNT(*) AS pending_leaves
       FROM leaves l
       INNER JOIN users u ON l.user_id = u.user_id
       WHERE l.status = 'Pending' AND u.status = 'active' AND u.role = 'staff'`
    );
    const pendingLeaves = Number(leaveCountRows[0].pending_leaves) || 0;

    // 5. Monthly Payroll Total (sums net_salary across ALL semi-monthly periods H1 + H2 in the month)
    let payrollMonth = currentMonth;
    let [payrollSumRows] = await pool.execute(
      `SELECT COALESCE(SUM(net_salary), 0) AS total_payroll,
              COUNT(*) AS payroll_count,
              COUNT(DISTINCT pay_period) AS period_count,
              GROUP_CONCAT(DISTINCT pay_period ORDER BY pay_period SEPARATOR ',') AS periods_csv
       FROM payrolls
       WHERE pay_month = ?`,
      [currentMonth]
    );

    if (Number(payrollSumRows[0].payroll_count) === 0) {
      const [latestMonthRows] = await pool.execute(
        'SELECT pay_month FROM payrolls ORDER BY pay_month DESC, pay_period DESC LIMIT 1'
      );
      if (latestMonthRows.length > 0) {
        payrollMonth = latestMonthRows[0].pay_month;
        [payrollSumRows] = await pool.execute(
          `SELECT COALESCE(SUM(net_salary), 0) AS total_payroll,
                  COUNT(*) AS payroll_count,
                  COUNT(DISTINCT pay_period) AS period_count,
                  GROUP_CONCAT(DISTINCT pay_period ORDER BY pay_period SEPARATOR ',') AS periods_csv
           FROM payrolls
           WHERE pay_month = ?`,
          [payrollMonth]
        );
      }
    }

    const monthlyPayrollTotal = Number(payrollSumRows[0].total_payroll) || 0;
    const payrollPeriodCount = Number(payrollSumRows[0].period_count) || 0;
    const payrollPeriods = payrollSumRows[0].periods_csv
      ? String(payrollSumRows[0].periods_csv).split(',').filter(Boolean)
      : [];

    // 6. Recent Attendance table (last 10 entries, preserved for API backwards compatibility)
    const [recentRows] = await pool.execute(
      `SELECT a.attendance_id, a.att_date, a.check_in, a.check_out, a.distance_meters,
              a.work_hours, a.overtime_hours, a.status,
              u.emp_code, u.full_name, u.designation, d.dept_name
       FROM attendance a
       INNER JOIN users u ON a.user_id = u.user_id
       LEFT JOIN departments d ON u.dept_id = d.dept_id
       WHERE u.role = 'staff'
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
          todayPresent,
          todayLate,
          todayOnLeave,
          pendingLeaves,
          monthlyPayrollTotal,
          payrollMonth,
          payrollPeriodCount,
          payrollPeriods,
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
    const todayStr = getNepalTodayYMD();
    const currentMonth = todayStr.slice(0, 7);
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
