/**
 * Local date and time formatting utilities to avoid UTC off-by-one shifts
 * (important in Nepal Standard Time, UTC+05:45).
 */

function pad2(num) {
  return String(num).padStart(2, '0');
}

function formatDateYMD(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function formatDateTimeSQL(date) {
  return `${formatDateYMD(date)} ${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}

function formatYearMonth(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

function isValidYMD(str) {
  if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function isValidYearMonth(str) {
  if (typeof str !== 'string' || !/^\d{4}-\d{2}$/.test(str)) return false;
  const [, m] = str.split('-').map(Number);
  return m >= 1 && m <= 12;
}

function parseLocalDate(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/**
 * Parses a MySQL DATETIME string ('YYYY-MM-DD HH:MM:SS') as local time.
 */
function parseLocalDateTime(dtStr) {
  if (dtStr instanceof Date) return dtStr;
  const [datePart, timePart = '00:00:00'] = String(dtStr).trim().split(' ');
  const [y, m, d] = datePart.split('-').map(Number);
  const [hh, mm, ss] = timePart.split(':').map(Number);
  return new Date(y, m - 1, d, hh || 0, mm || 0, ss || 0);
}

/**
 * Returns every date string ('YYYY-MM-DD') inclusively from startYMD to endYMD.
 */
function enumerateDatesInclusive(startYMD, endYMD) {
  const dates = [];
  const current = parseLocalDate(startYMD);
  const end = parseLocalDate(endYMD);

  while (current <= end) {
    dates.push(formatDateYMD(current));
    current.setDate(current.getDate() + 1);
  }
  return dates;
}

/**
 * Calculates inclusive calendar days between two YYYY-MM-DD dates.
 */
function calculateInclusiveDays(startYMD, endYMD) {
  const start = parseLocalDate(startYMD);
  const end = parseLocalDate(endYMD);
  const diffMs = end.getTime() - start.getTime();
  return Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1;
}

/**
 * Returns startDate and endDate ('YYYY-MM-DD') for a given 'YYYY-MM' string.
 */
function getMonthDateRange(payMonth) {
  const [year, month] = payMonth.split('-').map(Number);
  const startDate = `${year}-${pad2(month)}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const endDate = `${year}-${pad2(month)}-${pad2(lastDay)}`;
  return { startDate, endDate, daysInMonth: lastDay };
}

/**
 * Returns current date in Nepal Standard Time (UTC+05:45) as 'YYYY-MM-DD'.
 */
function getNepalTodayYMD() {
  const nowUtcMs = Date.now();
  const nepalOffsetMs = (5 * 60 + 45) * 60 * 1000;
  const nepalDate = new Date(nowUtcMs + nepalOffsetMs);
  return `${nepalDate.getUTCFullYear()}-${pad2(nepalDate.getUTCMonth() + 1)}-${pad2(nepalDate.getUTCDate())}`;
}

/**
 * Returns the inclusive date range for a 15-day semi-monthly pay period:
 *   H1 -> YYYY-MM-01 to YYYY-MM-15
 *   H2 -> YYYY-MM-16 to YYYY-MM-{lastDayOfMonth}
 */
function getPayPeriodRange(payMonth, payPeriod = 'H1') {
  const [year, month] = payMonth.split('-').map(Number);
  const lastDay = new Date(year, month, 0).getDate();
  const period = payPeriod === 'H2' ? 'H2' : 'H1';

  if (period === 'H1') {
    return {
      pay_month: payMonth,
      pay_period: 'H1',
      period_start: `${year}-${pad2(month)}-01`,
      period_end: `${year}-${pad2(month)}-15`,
      last_day_of_month: lastDay,
    };
  }

  return {
    pay_month: payMonth,
    pay_period: 'H2',
    period_start: `${year}-${pad2(month)}-16`,
    period_end: `${year}-${pad2(month)}-${pad2(lastDay)}`,
    last_day_of_month: lastDay,
  };
}

/**
 * Counts working days inclusively between startYMD and endYMD excluding Saturdays
 * (standard weekly holiday in Nepal).
 */
function countWorkingDaysExcludingSaturdays(startYMD, endYMD) {
  let count = 0;
  const current = parseLocalDate(startYMD);
  const end = parseLocalDate(endYMD);

  while (current <= end) {
    if (current.getDay() !== 6) {
      count += 1;
    }
    current.setDate(current.getDate() + 1);
  }
  return count;
}

module.exports = {
  pad2,
  formatDateYMD,
  formatDateTimeSQL,
  formatYearMonth,
  isValidYMD,
  isValidYearMonth,
  parseLocalDate,
  parseLocalDateTime,
  enumerateDatesInclusive,
  calculateInclusiveDays,
  getMonthDateRange,
  getNepalTodayYMD,
  getPayPeriodRange,
  countWorkingDaysExcludingSaturdays,
};
