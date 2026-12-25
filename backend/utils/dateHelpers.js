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
 * Returns current date/time parts strictly in Asia/Kathmandu timezone
 * using Intl.DateTimeFormat (immune to server OS / UTC offset).
 */
function getNepalNow(date = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kathmandu',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== 'literal') parts[part.type] = part.value;
  }
  const hours = Number(parts.hour);
  const minutes = Number(parts.minute);
  const seconds = Number(parts.second);
  const ymd = `${parts.year}-${parts.month}-${parts.day}`;
  return {
    ymd,
    sqlDateTime: `${ymd} ${parts.hour}:${parts.minute}:${parts.second}`,
    hours,
    minutes,
    seconds,
    totalSeconds: hours * 3600 + minutes * 60 + seconds,
  };
}

/**
 * Safely parses 'HH:MM' or 'HH:MM:SS' into seconds since midnight.
 * Returns null for invalid input.
 */
function parseTimeToSeconds(timeStr) {
  if (typeof timeStr !== 'string') return null;
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(timeStr.trim());
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  const ss = match[3] !== undefined ? Number(match[3]) : 0;
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59 || ss < 0 || ss > 59) return null;
  return hh * 3600 + mm * 60 + ss;
}

/**
 * Formats 'HH:MM' or 'HH:MM:SS' into 12-hour AM/PM format (e.g. '10:00 AM', '6:00 PM').
 */
function formatTime12Hour(timeStr) {
  const totalSec = parseTimeToSeconds(timeStr);
  if (totalSec === null) return String(timeStr || '');
  const hh = Math.floor(totalSec / 3600);
  const mm = Math.floor((totalSec % 3600) / 60);
  const suffix = hh >= 12 ? 'PM' : 'AM';
  const hour12 = hh % 12 || 12;
  return `${hour12}:${pad2(mm)} ${suffix}`;
}

/**
 * Checks if currentSeconds (since midnight in Asia/Kathmandu) falls inclusively
 * within [shiftStart, shiftEnd]. Supports both daytime (start <= end) and
 * overnight (start > end) shifts.
 */
function isWithinOfficeHours(currentSeconds, shiftStart, shiftEnd) {
  const startSec = parseTimeToSeconds(shiftStart);
  const endSec = parseTimeToSeconds(shiftEnd);
  if (startSec === null || endSec === null) {
    return { valid: false, allowed: false, startFormatted: '', endFormatted: '' };
  }

  const allowed =
    startSec <= endSec
      ? currentSeconds >= startSec && currentSeconds <= endSec
      : currentSeconds >= startSec || currentSeconds <= endSec;

  return {
    valid: true,
    allowed,
    startFormatted: formatTime12Hour(shiftStart),
    endFormatted: formatTime12Hour(shiftEnd),
  };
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
  getNepalNow,
  parseTimeToSeconds,
  formatTime12Hour,
  isWithinOfficeHours,
  getPayPeriodRange,
  countWorkingDaysExcludingSaturdays,
};
