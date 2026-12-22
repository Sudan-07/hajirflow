/**
 * HajirFlow Core Algorithm #2: Nepal Labour Act, 2074 (2017)
 * 15-Day Semi-Monthly (Bi-Monthly) Payroll Engine
 * -------------------------------------------------------------------------
 *   H1 -> 1st–15th of month
 *   H2 -> 16th–End of month
 *
 *   period_basic_salary   = round(basic_salary / 2, 2)
 *   working_days          = days in [period_start..period_end] excluding Saturdays
 *   daily_rate            = period_basic_salary / working_days
 *   hourly_rate           = daily_rate / 8
 *   overtime_pay          = overtime_hours * hourly_rate * 1.5
 *   absent_days           = max(0, working_days - (present + late + half + paid_leave))
 *   attendance_deductions = (absent_days * daily_rate) + (half_days * 0.5 * daily_rate)
 *
 *   PF / SSF & Gratuity (strictly on period_basic_salary so H1 + H2 = monthly total):
 *     PF   -> Emp 10% (deducted), Empr 10%, Gratuity 8.33%
 *     SSF  -> Emp 11% (deducted), Empr 20%, Gratuity 0%
 *     NONE -> 0, 0, 0
 *
 *   Festival Allowance / Dashain Bonus (Sec. 37):
 *     Full 1 month basic_salary (>= 12 months service) or pro-rata (< 12 months)
 *     Enforced once per fiscal/calendar year across ALL periods.
 *
 *   gross_earnings   = period_basic_salary + overtime_pay + festival_allowance
 *   total_deductions = attendance_deductions + employee_pf_ssf
 *   net_salary       = max(0, gross_earnings - total_deductions)
 */

const {
  enumerateDatesInclusive,
  getNepalTodayYMD,
  getPayPeriodRange,
  countWorkingDaysExcludingSaturdays,
} = require('./dateHelpers');
const { PAID_LEAVE_TYPES, MATERNITY_LEAVE_PAID, calculateServiceMonths } = require('./leavePolicy');

const OVERTIME_MULTIPLIER = 1.5;
const HOURS_PER_DAY = 8;

const DEFAULT_RATES = {
  default_contribution_scheme: 'PF',
  pf_employee_rate: 10.0,
  pf_employer_rate: 10.0,
  gratuity_rate: 8.33,
  ssf_employee_rate: 11.0,
  ssf_employer_rate: 20.0,
};

function roundCurrency(value) {
  const num = Number(value) || 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

/**
 * Checks whether a given pay period has completed relative to current Nepal date (UTC+05:45).
 */
function checkPeriodUnlock(payMonth, payPeriod, todayYMD = getNepalTodayYMD()) {
  const range = getPayPeriodRange(payMonth, payPeriod);
  const unlocked = todayYMD >= range.period_end;

  let message = null;
  if (!unlocked) {
    if (range.pay_period === 'H1') {
      message = `Payroll for 1st–15th (${payMonth}) can only be generated on or after ${range.period_end} (15th of the month).`;
    } else {
      message = `Payroll for 16th–End (${payMonth}) can only be generated on or after ${range.period_end} (last day of the month).`;
    }
  }

  return {
    ...range,
    today: todayYMD,
    unlocked,
    message,
  };
}

/**
 * Computes PF/SSF and Gratuity strictly on the provided base (period_basic_salary).
 */
function calculateStatutoryContributions(periodBasicSalary, scheme = 'PF', rates = DEFAULT_RATES) {
  const base = Number(periodBasicSalary) || 0;
  const activeScheme = ['PF', 'SSF', 'NONE'].includes(scheme) ? scheme : 'PF';

  const pfEmpRate = Number(rates?.pf_employee_rate ?? DEFAULT_RATES.pf_employee_rate);
  const pfEmprRate = Number(rates?.pf_employer_rate ?? DEFAULT_RATES.pf_employer_rate);
  const gratRate = Number(rates?.gratuity_rate ?? DEFAULT_RATES.gratuity_rate);
  const ssfEmpRate = Number(rates?.ssf_employee_rate ?? DEFAULT_RATES.ssf_employee_rate);
  const ssfEmprRate = Number(rates?.ssf_employer_rate ?? DEFAULT_RATES.ssf_employer_rate);

  if (activeScheme === 'PF') {
    return {
      contribution_scheme: 'PF',
      employee_pf_ssf: roundCurrency((base * pfEmpRate) / 100),
      employer_pf_ssf: roundCurrency((base * pfEmprRate) / 100),
      employer_gratuity: roundCurrency((base * gratRate) / 100),
    };
  }

  if (activeScheme === 'SSF') {
    return {
      contribution_scheme: 'SSF',
      employee_pf_ssf: roundCurrency((base * ssfEmpRate) / 100),
      employer_pf_ssf: roundCurrency((base * ssfEmprRate) / 100),
      employer_gratuity: 0,
    };
  }

  return {
    contribution_scheme: 'NONE',
    employee_pf_ssf: 0,
    employer_pf_ssf: 0,
    employer_gratuity: 0,
  };
}

/**
 * Computes Dashain / Festival Allowance on FULL monthly basic_salary (Sec. 37).
 */
function calculateFestivalAllowance({ basicSalary, joinDate, periodEnd, includeFestivalAllowance }) {
  if (!includeFestivalAllowance) {
    return { festival_allowance: 0, service_months: 0 };
  }
  const basic = Number(basicSalary) || 0;
  const serviceMonths = calculateServiceMonths(joinDate, periodEnd);

  if (serviceMonths >= 12) {
    return { festival_allowance: roundCurrency(basic), service_months: serviceMonths };
  }

  const proRata = (basic * serviceMonths) / 12;
  return { festival_allowance: roundCurrency(proRata), service_months: serviceMonths };
}

/**
 * Pure bi-monthly payroll calculation formula (unit-testable).
 */
function calculatePayrollBreakdown({
  basicSalary,
  payMonth = '2026-12',
  payPeriod = 'H1',
  workingDays = null,
  presentDays = 0,
  lateDays = 0,
  halfDays = 0,
  paidLeaveDays = 0,
  overtimeHours = 0,
  contributionScheme = 'PF',
  rates = DEFAULT_RATES,
  includeFestivalAllowance = false,
  joinDate = null,
}) {
  const range = getPayPeriodRange(payMonth, payPeriod);
  const fullBasic = roundCurrency(Number(basicSalary) || 0);
  const periodBasic = roundCurrency(fullBasic / 2);
  const workDays =
    workingDays !== null && workingDays !== undefined
      ? Math.max(1, Number(workingDays))
      : Math.max(1, countWorkingDaysExcludingSaturdays(range.period_start, range.period_end));

  const present = Number(presentDays) || 0;
  const late = Number(lateDays) || 0;
  const half = Number(halfDays) || 0;
  const paidLeave = Number(paidLeaveDays) || 0;
  const otHours = Number(overtimeHours) || 0;

  const dailyRate = periodBasic / workDays;
  const hourlyRate = dailyRate / HOURS_PER_DAY;
  const overtimePay = otHours * hourlyRate * OVERTIME_MULTIPLIER;

  const absentDays = Math.max(0, workDays - (present + late + half + paidLeave));
  const attendanceDeductions = absentDays * dailyRate + half * 0.5 * dailyRate;

  // Statutory PF / SSF / Gratuity strictly on period_basic_salary
  const statutory = calculateStatutoryContributions(periodBasic, contributionScheme, rates);

  // Dashain bonus on full monthly basic_salary (or pro-rata by service months)
  const festival = calculateFestivalAllowance({
    basicSalary: fullBasic,
    joinDate,
    periodEnd: range.period_end,
    includeFestivalAllowance,
  });

  const grossEarnings = periodBasic + overtimePay + festival.festival_allowance;
  const totalDeductions = attendanceDeductions + statutory.employee_pf_ssf;
  const netSalary = Math.max(0, grossEarnings - totalDeductions);

  return {
    pay_month: range.pay_month,
    pay_period: range.pay_period,
    period_start: range.period_start,
    period_end: range.period_end,
    working_days: workDays,
    present_days: present,
    late_days: late,
    half_days: half,
    paid_leave_days: paidLeave,
    absent_days: absentDays,
    overtime_hours: roundCurrency(otHours),
    basic_salary: fullBasic,
    period_basic_salary: periodBasic,
    daily_rate: roundCurrency(dailyRate),
    hourly_rate: roundCurrency(hourlyRate),
    overtime_pay: roundCurrency(overtimePay),
    deductions: roundCurrency(attendanceDeductions),
    contribution_scheme: statutory.contribution_scheme,
    employee_pf_ssf: statutory.employee_pf_ssf,
    employer_pf_ssf: statutory.employer_pf_ssf,
    employer_gratuity: statutory.employer_gratuity,
    festival_allowance: festival.festival_allowance,
    include_festival_allowance: Boolean(includeFestivalAllowance),
    service_months: festival.service_months,
    gross_earnings: roundCurrency(grossEarnings),
    total_deductions: roundCurrency(totalDeductions),
    net_salary: roundCurrency(netSalary),
  };
}

async function getStatutoryRates(db) {
  const [rows] = await db.execute(
    `SELECT default_contribution_scheme, pf_employee_rate, pf_employer_rate,
            gratuity_rate, ssf_employee_rate, ssf_employer_rate
     FROM office_settings ORDER BY setting_id ASC LIMIT 1`
  );
  if (rows.length === 0) return { ...DEFAULT_RATES };
  return {
    default_contribution_scheme: rows[0].default_contribution_scheme || 'PF',
    pf_employee_rate: Number(rows[0].pf_employee_rate),
    pf_employer_rate: Number(rows[0].pf_employer_rate),
    gratuity_rate: Number(rows[0].gratuity_rate),
    ssf_employee_rate: Number(rows[0].ssf_employee_rate),
    ssf_employer_rate: Number(rows[0].ssf_employer_rate),
  };
}

/**
 * Aggregates one staff member's attendance & approved leaves strictly inside [period_start..period_end].
 */
async function aggregateStaffPayroll(db, user, payMonth, payPeriod = 'H1', options = {}) {
  const { includeFestivalAllowance = false, rates = null } = options;
  const range = getPayPeriodRange(payMonth, payPeriod);
  const { period_start: startDate, period_end: endDate } = range;
  const workingDays = countWorkingDaysExcludingSaturdays(startDate, endDate);
  const activeRates = rates || (await getStatutoryRates(db));

  // 1. Attendance rows strictly within the 15-day period
  const [attRows] = await db.execute(
    `SELECT att_date, status, overtime_hours
     FROM attendance
     WHERE user_id = ? AND att_date BETWEEN ? AND ?`,
    [user.user_id, startDate, endDate]
  );

  // 2. Approved leaves overlapping this period
  const [leaveRows] = await db.execute(
    `SELECT leave_type, start_date, end_date
     FROM leaves
     WHERE user_id = ?
       AND status = 'Approved'
       AND start_date <= ?
       AND end_date >= ?`,
    [user.user_id, endDate, startDate]
  );

  const paidLeaveDateSet = new Set();
  const unpaidLeaveDateSet = new Set();

  for (const leave of leaveRows) {
    const overlapStart = leave.start_date < startDate ? startDate : leave.start_date;
    const overlapEnd = leave.end_date > endDate ? endDate : leave.end_date;
    const dates = enumerateDatesInclusive(overlapStart, overlapEnd);

    if (leave.leave_type === 'Unpaid') {
      dates.forEach((d) => {
        if (new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))).getDay() !== 6) {
          unpaidLeaveDateSet.add(d);
        }
      });
    } else if (leave.leave_type === 'Maternity') {
      const fullLeaveDates = enumerateDatesInclusive(leave.start_date, leave.end_date);
      const paidPortion = new Set(fullLeaveDates.slice(0, MATERNITY_LEAVE_PAID));
      dates.forEach((d) => {
        if (new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))).getDay() === 6) return;
        if (paidPortion.has(d)) paidLeaveDateSet.add(d);
        else unpaidLeaveDateSet.add(d);
      });
    } else if (PAID_LEAVE_TYPES.includes(leave.leave_type)) {
      dates.forEach((d) => {
        if (new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))).getDay() !== 6) {
          paidLeaveDateSet.add(d);
        }
      });
    }
  }

  let presentDays = 0;
  let lateDays = 0;
  let halfDays = 0;
  let overtimeHours = 0;
  const accountedPaidLeaveDates = new Set(paidLeaveDateSet);

  for (const row of attRows) {
    const [y, m, d] = row.att_date.split('-').map(Number);
    if (new Date(y, m - 1, d).getDay() === 6) continue; // ignore Saturday rows

    if (row.status === 'Present') {
      presentDays += 1;
      overtimeHours += Number(row.overtime_hours) || 0;
      accountedPaidLeaveDates.delete(row.att_date);
    } else if (row.status === 'Late') {
      lateDays += 1;
      overtimeHours += Number(row.overtime_hours) || 0;
      accountedPaidLeaveDates.delete(row.att_date);
    } else if (row.status === 'Half-Day') {
      halfDays += 1;
      overtimeHours += Number(row.overtime_hours) || 0;
      accountedPaidLeaveDates.delete(row.att_date);
    } else if (row.status === 'On Leave') {
      if (!unpaidLeaveDateSet.has(row.att_date)) {
        accountedPaidLeaveDates.add(row.att_date);
      }
    }
  }

  const paidLeaveDays = accountedPaidLeaveDates.size;

  // 3. Once-per-year festival allowance guard across ALL periods (unless regenerating same month + period)
  let applyFestival = Boolean(includeFestivalAllowance);
  let festivalSkippedReason = null;
  if (applyFestival) {
    const payYear = payMonth.slice(0, 4);
    const [existingFest] = await db.execute(
      `SELECT pay_month, pay_period, festival_allowance
       FROM payrolls
       WHERE user_id = ?
         AND pay_month LIKE ?
         AND NOT (pay_month = ? AND pay_period = ?)
         AND festival_allowance > 0
       LIMIT 1`,
      [user.user_id, `${payYear}-%`, payMonth, range.pay_period]
    );
    if (existingFest.length > 0) {
      applyFestival = false;
      festivalSkippedReason = `Already paid in ${existingFest[0].pay_month} ${existingFest[0].pay_period}`;
    }
  }

  const scheme = user.contribution_scheme || activeRates.default_contribution_scheme || 'PF';

  const breakdown = calculatePayrollBreakdown({
    basicSalary: user.basic_salary,
    payMonth,
    payPeriod: range.pay_period,
    workingDays,
    presentDays,
    lateDays,
    halfDays,
    paidLeaveDays,
    overtimeHours,
    contributionScheme: scheme,
    rates: activeRates,
    includeFestivalAllowance: applyFestival,
    joinDate: user.join_date,
  });

  return {
    user_id: user.user_id,
    ...breakdown,
    unpaid_leave_days: unpaidLeaveDateSet.size,
    festival_skipped_reason: festivalSkippedReason,
  };
}

module.exports = {
  OVERTIME_MULTIPLIER,
  PAID_LEAVE_TYPES,
  DEFAULT_RATES,
  roundCurrency,
  getNepalTodayYMD,
  getPayPeriodRange,
  countWorkingDaysExcludingSaturdays,
  checkPeriodUnlock,
  calculateStatutoryContributions,
  calculateFestivalAllowance,
  calculatePayrollBreakdown,
  getStatutoryRates,
  aggregateStaffPayroll,
};
