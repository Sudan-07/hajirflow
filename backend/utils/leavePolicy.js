/**
 * Nepal Labour Act, 2074 (2017) — Statutory Leave Policy & Balance Engine
 * ------------------------------------------------------------------------
 * Implements statutory leave entitlements and eligibility checks:
 *  - Home (Annual) Leave (Sec. 43): 1 day per 20 days worked (capped at 90 days accumulation)
 *  - Sick Leave (Sec. 44): 12 days/year fully paid (pro-rated if < 12 months service).
 *      > 3 consecutive days requires a medical certificate (medical_note_required = true).
 *  - Mourning / Kriya Leave (Sec. 48): 13 days/year fully paid.
 *  - Maternity Leave (Sec. 45): 98 days total (60 days paid) — Female employees only.
 *  - Paternity Leave (Sec. 45(7)): 15 days fully paid — Male employees only.
 *  - Unpaid Leave: Unlimited (deducted from monthly payroll).
 */

const { parseLocalDate } = require('./dateHelpers');

const LEAVE_TYPES = ['Home', 'Sick', 'Mourning', 'Maternity', 'Paternity', 'Unpaid'];
const PAID_LEAVE_TYPES = ['Home', 'Sick', 'Mourning', 'Maternity', 'Paternity'];

const HOME_LEAVE_MAX_CAP = 90;
const SICK_LEAVE_ANNUAL = 12;
const MOURNING_LEAVE_ANNUAL = 13;
const MATERNITY_LEAVE_TOTAL = 98;
const MATERNITY_LEAVE_PAID = 60;
const PATERNITY_LEAVE_ANNUAL = 15;
const SICK_MEDICAL_NOTE_THRESHOLD = 3;

/**
 * Computes completed months of service between join_date and a reference date.
 * @param {string} joinDateYMD - 'YYYY-MM-DD'
 * @param {Date|string} refDate
 * @returns {number} Completed full/partial months (clamped >= 0)
 */
function calculateServiceMonths(joinDateYMD, refDate = new Date()) {
  if (!joinDateYMD) return 12;
  const join = parseLocalDate(String(joinDateYMD).slice(0, 10));
  const ref = typeof refDate === 'string' ? parseLocalDate(refDate.slice(0, 10)) : refDate;
  if (ref < join) return 0;

  let months = (ref.getFullYear() - join.getFullYear()) * 12 + (ref.getMonth() - join.getMonth());
  // If ref day hasn't reached join day yet, subtract 1 month (except when ref is last day of month)
  const refLastDay = new Date(ref.getFullYear(), ref.getMonth() + 1, 0).getDate();
  if (ref.getDate() < join.getDate() && ref.getDate() < refLastDay) {
    months -= 1;
  }
  return Math.max(0, months);
}

/**
 * Pure formula to compute Nepal Labour Act statutory leave entitlements
 * given user info and total days worked (for Home leave accrual).
 */
function computeLeaveEntitlements({ joinDate, gender = 'Male', workedDays = 0, referenceDate = new Date() }) {
  const ref = typeof referenceDate === 'string' ? parseLocalDate(referenceDate) : referenceDate;
  const serviceMonths = calculateServiceMonths(joinDate, ref);
  const effectiveYearMonths = Math.min(12, Math.max(1, serviceMonths));

  // Home Leave (Sec. 43): 1 day per 20 days worked, capped at 90 days.
  // For employees with multi-year tenure, estimate baseline historical accrual (~20 worked days/month)
  // plus actual logged attendance days so seeded staff have realistic balances.
  const actualAccrued = Math.floor(Math.max(0, Number(workedDays) || 0) / 20);
  const baselineFromTenure = serviceMonths >= 12 ? Math.min(HOME_LEAVE_MAX_CAP, Math.floor((serviceMonths * 20) / 20)) : actualAccrued;
  const homeEntitled = Math.min(HOME_LEAVE_MAX_CAP, Math.max(actualAccrued, baselineFromTenure));

  // Sick Leave (Sec. 44): 12 days/year (pro-rated if joined < 12 months ago)
  const sickEntitled =
    serviceMonths >= 12
      ? SICK_LEAVE_ANNUAL
      : Math.max(1, Math.round((SICK_LEAVE_ANNUAL * effectiveYearMonths) / 12));

  // Mourning / Kriya Leave (Sec. 48): 13 days/year fully paid
  const mourningEntitled = MOURNING_LEAVE_ANNUAL;

  const entitlements = {
    Home: {
      leave_type: 'Home',
      label: 'Home (Annual) Leave',
      section: 'Sec. 43',
      paid: true,
      entitled: homeEntitled,
      max_cap: HOME_LEAVE_MAX_CAP,
      note: '1 day per 20 days worked (max 90 days cap)',
    },
    Sick: {
      leave_type: 'Sick',
      label: 'Sick Leave',
      section: 'Sec. 44',
      paid: true,
      entitled: sickEntitled,
      note: '12 days/yr paid; medical certificate required if >3 days',
    },
    Mourning: {
      leave_type: 'Mourning',
      label: 'Mourning (Kriya) Leave',
      section: 'Sec. 48',
      paid: true,
      entitled: mourningEntitled,
      note: '13 days/yr fully paid',
    },
  };

  if (gender === 'Female') {
    entitlements.Maternity = {
      leave_type: 'Maternity',
      label: 'Maternity Leave',
      section: 'Sec. 45',
      paid: true,
      paid_days: MATERNITY_LEAVE_PAID,
      entitled: MATERNITY_LEAVE_TOTAL,
      note: '98 days total (60 days paid) — Female employees',
    };
  } else if (gender === 'Male') {
    entitlements.Paternity = {
      leave_type: 'Paternity',
      label: 'Paternity Leave',
      section: 'Sec. 45(7)',
      paid: true,
      entitled: PATERNITY_LEAVE_ANNUAL,
      note: '15 days fully paid — Male employees',
    };
  }

  entitlements.Unpaid = {
    leave_type: 'Unpaid',
    label: 'Unpaid Leave',
    section: 'Policy',
    paid: false,
    entitled: null, // unlimited
    note: 'Unlimited; deducted from monthly salary',
  };

  return { serviceMonths, entitlements };
}

/**
 * Validates whether a user is allowed to apply for a leave type and duration.
 */
function validateLeaveEligibility({ leaveType, totalDays, gender, balanceMap }) {
  if (!LEAVE_TYPES.includes(leaveType)) {
    return { ok: false, message: 'Please select a valid Nepal Labour Act leave type.' };
  }

  if (leaveType === 'Maternity' && gender !== 'Female') {
    return {
      ok: false,
      message: 'Maternity Leave (Sec. 45) is only available for female employees.',
    };
  }

  if (leaveType === 'Paternity' && gender !== 'Male') {
    return {
      ok: false,
      message: 'Paternity Leave (Sec. 45(7)) is only available for male employees.',
    };
  }

  const medicalNoteRequired =
    leaveType === 'Sick' && Number(totalDays) > SICK_MEDICAL_NOTE_THRESHOLD;

  if (leaveType === 'Unpaid') {
    return { ok: true, medicalNoteRequired: false };
  }

  const info = balanceMap?.[leaveType];
  if (!info) {
    return { ok: false, message: `Leave type "${leaveType}" is not eligible for your profile.` };
  }

  if (Number(totalDays) > info.remaining) {
    return {
      ok: false,
      message: `Insufficient ${info.label} balance: requested ${totalDays} day(s), but only ${info.remaining} day(s) remaining (entitled: ${info.entitled}, used: ${info.used}, pending: ${info.pending}).`,
    };
  }

  return { ok: true, medicalNoteRequired };
}

/**
 * Queries MySQL for a user's worked days and used/pending leaves in the current year
 * and returns a full statutory balance summary.
 */
async function getUserLeaveBalance(db, userId, targetYear = new Date().getFullYear()) {
  const [userRows] = await db.execute(
    'SELECT user_id, emp_code, full_name, gender, join_date FROM users WHERE user_id = ? LIMIT 1',
    [userId]
  );
  if (userRows.length === 0) return null;
  const user = userRows[0];

  // Count distinct worked days across all logged attendance
  const [workedRows] = await db.execute(
    `SELECT COUNT(*) AS worked_days
     FROM attendance
     WHERE user_id = ? AND status IN ('Present', 'Late', 'Half-Day')`,
    [userId]
  );
  const workedDays = Number(workedRows[0].worked_days) || 0;

  const yearStart = `${targetYear}-01-01`;
  const yearEnd = `${targetYear}-12-31`;

  // Sum approved & pending leaves in the target year (Home/Maternity/Paternity include current year)
  const [leaveAggRows] = await db.execute(
    `SELECT leave_type, status, COALESCE(SUM(total_days), 0) AS days
     FROM leaves
     WHERE user_id = ?
       AND status IN ('Approved', 'Pending')
       AND start_date <= ?
       AND end_date >= ?
     GROUP BY leave_type, status`,
    [userId, yearEnd, yearStart]
  );

  const usedMap = {};
  const pendingMap = {};
  for (const row of leaveAggRows) {
    if (row.status === 'Approved') {
      usedMap[row.leave_type] = (usedMap[row.leave_type] || 0) + Number(row.days);
    } else if (row.status === 'Pending') {
      pendingMap[row.leave_type] = (pendingMap[row.leave_type] || 0) + Number(row.days);
    }
  }

  const { serviceMonths, entitlements } = computeLeaveEntitlements({
    joinDate: user.join_date,
    gender: user.gender || 'Male',
    workedDays,
    referenceDate: new Date(),
  });

  const balances = {};
  for (const [type, meta] of Object.entries(entitlements)) {
    const used = usedMap[type] || 0;
    const pending = pendingMap[type] || 0;
    const remaining = meta.entitled === null ? null : Math.max(0, meta.entitled - used - pending);
    balances[type] = {
      ...meta,
      used,
      pending,
      remaining,
    };
  }

  return {
    user: {
      user_id: user.user_id,
      emp_code: user.emp_code,
      full_name: user.full_name,
      gender: user.gender || 'Male',
      join_date: user.join_date,
      service_months: serviceMonths,
      worked_days: workedDays,
    },
    year: targetYear,
    balances,
    list: Object.values(balances),
  };
}

module.exports = {
  LEAVE_TYPES,
  PAID_LEAVE_TYPES,
  HOME_LEAVE_MAX_CAP,
  SICK_LEAVE_ANNUAL,
  MOURNING_LEAVE_ANNUAL,
  MATERNITY_LEAVE_TOTAL,
  MATERNITY_LEAVE_PAID,
  PATERNITY_LEAVE_ANNUAL,
  SICK_MEDICAL_NOTE_THRESHOLD,
  calculateServiceMonths,
  computeLeaveEntitlements,
  validateLeaveEligibility,
  getUserLeaveBalance,
};
