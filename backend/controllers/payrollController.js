const { pool } = require('../config/db');
const { isValidYearMonth, formatYearMonth } = require('../utils/dateHelpers');
const {
  getStatutoryRates,
  checkPeriodUnlock,
  aggregateStaffPayroll,
  roundCurrency,
} = require('../utils/payrollEngine');

function normalizePayrollRow(r) {
  const fullBasic = Number(r.basic_salary) || 0;
  const periodBasic = Number(r.period_basic_salary) || roundCurrency(fullBasic / 2);
  const ot = Number(r.overtime_pay) || 0;
  const fest = Number(r.festival_allowance) || 0;
  const attDed = Number(r.deductions) || 0;
  const empPfSsf = Number(r.employee_pf_ssf) || 0;
  return {
    ...r,
    pay_period: r.pay_period || 'H1',
    working_days: Number(r.working_days) || 0,
    present_days: Number(r.present_days) || 0,
    late_days: Number(r.late_days) || 0,
    half_days: Number(r.half_days) || 0,
    paid_leave_days: Number(r.paid_leave_days) || 0,
    absent_days: Number(r.absent_days) || 0,
    overtime_hours: Number(r.overtime_hours) || 0,
    basic_salary: fullBasic,
    period_basic_salary: periodBasic,
    overtime_pay: ot,
    deductions: attDed,
    contribution_scheme: r.contribution_scheme || 'PF',
    employee_pf_ssf: empPfSsf,
    employer_pf_ssf: Number(r.employer_pf_ssf) || 0,
    employer_gratuity: Number(r.employer_gratuity) || 0,
    festival_allowance: fest,
    include_festival_allowance: Boolean(r.include_festival_allowance),
    gross_earnings: Number(r.gross_earnings) || roundCurrency(periodBasic + ot + fest),
    total_deductions: Number(r.total_deductions) || roundCurrency(attDed + empPfSsf),
    net_salary: Number(r.net_salary) || 0,
  };
}

/**
 * POST /api/payrolls/generate (Admin)
 * Body: { pay_month: 'YYYY-MM', pay_period: 'H1' | 'H2', includeFestivalAllowance?: boolean }
 * Enforces strict period-completion lock against Nepal date (UTC+05:45).
 */
async function generateMonthlyPayroll(req, res) {
  const payMonth = String(req.body.pay_month || req.body.month || formatYearMonth(new Date())).trim();
  const payPeriod = String(req.body.pay_period || req.body.period || 'H1').trim().toUpperCase();
  const includeFestivalAllowance = Boolean(
    req.body.includeFestivalAllowance ?? req.body.include_festival_allowance ?? false
  );

  if (!isValidYearMonth(payMonth)) {
    return res.status(400).json({
      success: false,
      message: 'Please select a valid payroll month in YYYY-MM format.',
      errors: { pay_month: 'Invalid month format (use YYYY-MM).' },
    });
  }

  if (!['H1', 'H2'].includes(payPeriod)) {
    return res.status(400).json({
      success: false,
      message: 'Pay period must be either H1 (1st–15th) or H2 (16th–Month End).',
      errors: { pay_period: 'Invalid pay period.' },
    });
  }

  // STRICT PERIOD-COMPLETION LOCK (Nepal Standard Time, UTC+05:45)
  const lockStatus = checkPeriodUnlock(payMonth, payPeriod);
  if (!lockStatus.unlocked) {
    return res.status(400).json({
      success: false,
      message: lockStatus.message,
      data: {
        pay_month: payMonth,
        pay_period: payPeriod,
        period_start: lockStatus.period_start,
        period_end: lockStatus.period_end,
        today: lockStatus.today,
      },
    });
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const rates = await getStatutoryRates(connection);

    const [staffUsers] = await connection.execute(
      `SELECT user_id, emp_code, full_name, basic_salary, contribution_scheme, join_date
       FROM users
       WHERE status = 'active' AND role = 'staff'
       ORDER BY emp_code ASC`
    );

    if (staffUsers.length === 0) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'No active staff members found to generate payroll.',
      });
    }

    let generatedCount = 0;
    let festivalPaidCount = 0;
    let festivalSkippedCount = 0;

    for (const user of staffUsers) {
      const p = await aggregateStaffPayroll(connection, user, payMonth, payPeriod, {
        includeFestivalAllowance,
        rates,
      });

      if (includeFestivalAllowance) {
        if (p.festival_skipped_reason) festivalSkippedCount += 1;
        else if (p.festival_allowance > 0) festivalPaidCount += 1;
      }

      await connection.execute(
        `INSERT INTO payrolls
          (user_id, pay_month, pay_period, period_start, period_end,
           working_days, present_days, late_days, half_days, paid_leave_days, absent_days,
           overtime_hours, basic_salary, period_basic_salary, overtime_pay, deductions,
           contribution_scheme, employee_pf_ssf, employer_pf_ssf, employer_gratuity,
           festival_allowance, include_festival_allowance, gross_earnings, total_deductions,
           net_salary, payment_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')
         ON DUPLICATE KEY UPDATE
           period_start = VALUES(period_start),
           period_end = VALUES(period_end),
           working_days = VALUES(working_days),
           present_days = VALUES(present_days),
           late_days = VALUES(late_days),
           half_days = VALUES(half_days),
           paid_leave_days = VALUES(paid_leave_days),
           absent_days = VALUES(absent_days),
           overtime_hours = VALUES(overtime_hours),
           basic_salary = VALUES(basic_salary),
           period_basic_salary = VALUES(period_basic_salary),
           overtime_pay = VALUES(overtime_pay),
           deductions = VALUES(deductions),
           contribution_scheme = VALUES(contribution_scheme),
           employee_pf_ssf = VALUES(employee_pf_ssf),
           employer_pf_ssf = VALUES(employer_pf_ssf),
           employer_gratuity = VALUES(employer_gratuity),
           festival_allowance = VALUES(festival_allowance),
           include_festival_allowance = VALUES(include_festival_allowance),
           gross_earnings = VALUES(gross_earnings),
           total_deductions = VALUES(total_deductions),
           net_salary = VALUES(net_salary),
           generated_at = CURRENT_TIMESTAMP`,
        [
          p.user_id,
          p.pay_month,
          p.pay_period,
          p.period_start,
          p.period_end,
          p.working_days,
          p.present_days,
          p.late_days,
          p.half_days,
          p.paid_leave_days,
          p.absent_days,
          p.overtime_hours,
          p.basic_salary,
          p.period_basic_salary,
          p.overtime_pay,
          p.deductions,
          p.contribution_scheme,
          p.employee_pf_ssf,
          p.employer_pf_ssf,
          p.employer_gratuity,
          p.festival_allowance,
          p.include_festival_allowance ? 1 : 0,
          p.gross_earnings,
          p.total_deductions,
          p.net_salary,
        ]
      );
      generatedCount += 1;
    }

    await connection.commit();

    const [rows] = await pool.execute(
      `SELECT p.*, u.emp_code, u.full_name, u.designation, u.email, d.dept_name
       FROM payrolls p
       INNER JOIN users u ON p.user_id = u.user_id
       LEFT JOIN departments d ON u.dept_id = d.dept_id
       WHERE p.pay_month = ? AND p.pay_period = ?
       ORDER BY u.emp_code ASC`,
      [payMonth, payPeriod]
    );

    const records = rows.map(normalizePayrollRow);
    const totalNet = roundCurrency(records.reduce((sum, r) => sum + r.net_salary, 0));
    const periodLabel = payPeriod === 'H1' ? '1st–15th' : `16th–${lockStatus.last_day_of_month}`;

    let msg = `Payroll generated for ${generatedCount} staff member(s) for ${payMonth} (${periodLabel}). Total Net: Rs. ${totalNet.toLocaleString('en-NP', { minimumFractionDigits: 2 })}.`;
    if (includeFestivalAllowance) {
      if (festivalPaidCount > 0) {
        msg += ` Dashain Festival Allowance added for ${festivalPaidCount} employee(s).`;
      }
      if (festivalSkippedCount > 0) {
        msg += ` Skipped ${festivalSkippedCount} employee(s) who already received Festival Allowance in ${payMonth.slice(0, 4)}.`;
      }
    }

    return res.json({
      success: true,
      message: msg,
      data: records,
      meta: {
        pay_month: payMonth,
        pay_period: payPeriod,
        period_start: lockStatus.period_start,
        period_end: lockStatus.period_end,
        festivalPaidCount,
        festivalSkippedCount,
      },
    });
  } catch (err) {
    await connection.rollback();
    console.error('Generate payroll error:', err);
    return res.status(500).json({ success: false, message: 'Failed to generate payroll.' });
  } finally {
    connection.release();
  }
}

/**
 * GET /api/payrolls (Admin)
 * Supports ?month=YYYY-MM (or pay_month) and ?period=H1|H2 (or pay_period), dept_id, payment_status.
 */
async function listPayrolls(req, res) {
  try {
    const payMonth = String(req.query.month || req.query.pay_month || '').trim();
    const payPeriod = String(req.query.period || req.query.pay_period || '').trim().toUpperCase();
    const deptId = req.query.dept_id || '';
    const paymentStatus = req.query.payment_status || '';

    const conditions = [];
    const params = [];

    if (payMonth && isValidYearMonth(payMonth)) {
      conditions.push('p.pay_month = ?');
      params.push(payMonth);
    }
    if (payPeriod && ['H1', 'H2'].includes(payPeriod)) {
      conditions.push('p.pay_period = ?');
      params.push(payPeriod);
    }
    if (deptId) {
      conditions.push('u.dept_id = ?');
      params.push(Number(deptId));
    }
    if (paymentStatus && ['Pending', 'Paid'].includes(paymentStatus)) {
      conditions.push('p.payment_status = ?');
      params.push(paymentStatus);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [rows] = await pool.execute(
      `SELECT p.*, u.emp_code, u.full_name, u.designation, u.email, u.join_date, d.dept_name
       FROM payrolls p
       INNER JOIN users u ON p.user_id = u.user_id
       LEFT JOIN departments d ON u.dept_id = d.dept_id
       ${whereClause}
       ORDER BY p.pay_month DESC, p.pay_period DESC, u.emp_code ASC`,
      params
    );

    const records = rows.map(normalizePayrollRow);
    const summary = {
      count: records.length,
      paidCount: records.filter((r) => r.payment_status === 'Paid').length,
      pendingCount: records.filter((r) => r.payment_status === 'Pending').length,
      totalBasic: roundCurrency(records.reduce((s, r) => s + r.period_basic_salary, 0)),
      totalOvertimePay: roundCurrency(records.reduce((s, r) => s + r.overtime_pay, 0)),
      totalFestivalAllowance: roundCurrency(records.reduce((s, r) => s + r.festival_allowance, 0)),
      totalEmployeePfSsf: roundCurrency(records.reduce((s, r) => s + r.employee_pf_ssf, 0)),
      totalEmployerContributions: roundCurrency(
        records.reduce((s, r) => s + r.employer_pf_ssf + r.employer_gratuity, 0)
      ),
      totalDeductions: roundCurrency(records.reduce((s, r) => s + r.deductions, 0)),
      totalAllDeductions: roundCurrency(records.reduce((s, r) => s + r.total_deductions, 0)),
      totalNet: roundCurrency(records.reduce((s, r) => s + r.net_salary, 0)),
    };

    return res.json({
      success: true,
      data: {
        records,
        summary,
        lockStatus:
          payMonth && isValidYearMonth(payMonth) && ['H1', 'H2'].includes(payPeriod)
            ? checkPeriodUnlock(payMonth, payPeriod)
            : null,
      },
    });
  } catch (err) {
    console.error('List payrolls error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load payroll records.' });
  }
}

async function getMyPayrolls(req, res) {
  try {
    const [rows] = await pool.execute(
      `SELECT p.*, u.emp_code, u.full_name, u.designation, u.email, u.join_date, d.dept_name
       FROM payrolls p
       INNER JOIN users u ON p.user_id = u.user_id
       LEFT JOIN departments d ON u.dept_id = d.dept_id
       WHERE p.user_id = ?
       ORDER BY p.pay_month DESC, p.pay_period DESC`,
      [req.user.user_id]
    );

    return res.json({
      success: true,
      data: rows.map(normalizePayrollRow),
    });
  } catch (err) {
    console.error('Get my payrolls error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load your payslips.' });
  }
}

async function getPayrollById(req, res) {
  try {
    const payrollId = Number(req.params.id);
    if (!Number.isInteger(payrollId) || payrollId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid payroll ID.' });
    }
    const [rows] = await pool.execute(
      `SELECT p.*, u.emp_code, u.full_name, u.designation, u.email, u.phone, u.join_date, d.dept_name
       FROM payrolls p
       INNER JOIN users u ON p.user_id = u.user_id
       LEFT JOIN departments d ON u.dept_id = d.dept_id
       WHERE p.payroll_id = ? LIMIT 1`,
      [payrollId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Payslip not found.' });
    }
    const record = rows[0];
    if (req.user.role !== 'admin' && record.user_id !== req.user.user_id) {
      return res.status(403).json({ success: false, message: 'Access denied to this payslip.' });
    }

    const [officeRows] = await pool.execute(
      `SELECT office_name, pf_employee_rate, pf_employer_rate, gratuity_rate, ssf_employee_rate, ssf_employer_rate
       FROM office_settings ORDER BY setting_id ASC LIMIT 1`
    );
    const office = officeRows[0] || {};

    return res.json({
      success: true,
      data: {
        ...normalizePayrollRow(record),
        office_name: office.office_name || 'HajirFlow Organization',
        rates: {
          pf_employee_rate: Number(office.pf_employee_rate ?? 10),
          pf_employer_rate: Number(office.pf_employer_rate ?? 10),
          gratuity_rate: Number(office.gratuity_rate ?? 8.33),
          ssf_employee_rate: Number(office.ssf_employee_rate ?? 11),
          ssf_employer_rate: Number(office.ssf_employer_rate ?? 20),
        },
      },
    });
  } catch (err) {
    console.error('Get payroll by id error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load payslip details.' });
  }
}

async function updatePaymentStatus(req, res) {
  try {
    const payrollId = Number(req.params.id);
    if (!Number.isInteger(payrollId) || payrollId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid payroll ID.' });
    }
    const paymentStatus = String(req.body.payment_status || 'Paid').trim();

    if (!['Pending', 'Paid'].includes(paymentStatus)) {
      return res.status(400).json({
        success: false,
        message: 'Payment status must be Paid or Pending.',
      });
    }

    const [result] = await pool.execute(
      'UPDATE payrolls SET payment_status = ? WHERE payroll_id = ?',
      [paymentStatus, payrollId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Payroll record not found.' });
    }

    const [rows] = await pool.execute(
      `SELECT p.*, u.emp_code, u.full_name, u.designation, d.dept_name
       FROM payrolls p
       INNER JOIN users u ON p.user_id = u.user_id
       LEFT JOIN departments d ON u.dept_id = d.dept_id
       WHERE p.payroll_id = ? LIMIT 1`,
      [payrollId]
    );

    return res.json({
      success: true,
      message: `Payslip for ${rows[0].full_name} (${rows[0].pay_month} ${rows[0].pay_period}) marked as ${paymentStatus}.`,
      data: normalizePayrollRow(rows[0]),
    });
  } catch (err) {
    console.error('Update payroll status error:', err);
    return res.status(500).json({ success: false, message: 'Failed to update payment status.' });
  }
}

module.exports = {
  generateMonthlyPayroll,
  listPayrolls,
  getMyPayrolls,
  getPayrollById,
  updatePaymentStatus,
};
