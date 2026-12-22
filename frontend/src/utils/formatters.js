/**
 * Nepali Locale & Currency Formatting Utilities (NPR / Rs.)
 */

export function formatNPR(amount, includeDecimals = true) {
  const num = Number(amount) || 0;
  return `Rs. ${num.toLocaleString('en-NP', {
    minimumFractionDigits: includeDecimals ? 2 : 0,
    maximumFractionDigits: includeDecimals ? 2 : 0,
  })}`;
}

export function formatTimeFromSQL(dtStr) {
  if (!dtStr) return '—';
  const parts = String(dtStr).split(' ');
  const timePart = parts.length > 1 ? parts[1] : parts[0];
  const [hh, mm] = timePart.split(':').map(Number);
  if (Number.isNaN(hh) || Number.isNaN(mm)) return dtStr;
  const suffix = hh >= 12 ? 'PM' : 'AM';
  const hour12 = hh % 12 || 12;
  return `${String(hour12).padStart(2, '0')}:${String(mm).padStart(2, '0')} ${suffix}`;
}

export function formatDateReadable(ymd) {
  if (!ymd) return '—';
  const [y, m, d] = String(ymd).slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return ymd;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatMonthLabel(ym) {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym || '—';
  const [y, m] = ym.split('-').map(Number);
  const dt = new Date(y, m - 1, 1);
  return dt.toLocaleDateString('en-US', { year: 'numeric', month: 'long' });
}

export function getTodayYMD() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function getCurrentYearMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function getMonthLastDay(payMonth) {
  if (!payMonth || !/^\d{4}-\d{2}$/.test(payMonth)) return 30;
  const [y, m] = payMonth.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

export function getNepalTodayYMD() {
  const nepalMs = Date.now() + (5 * 60 + 45) * 60 * 1000;
  const dt = new Date(nepalMs);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

export function getPayPeriodRange(payMonth, payPeriod = 'H1') {
  const lastDay = getMonthLastDay(payMonth);
  if (payPeriod === 'H2') {
    return {
      period_start: `${payMonth}-16`,
      period_end: `${payMonth}-${String(lastDay).padStart(2, '0')}`,
      shortRange: `16th–${lastDay}`,
      label: `2nd Half (16th – ${lastDay})`,
    };
  }
  return {
    period_start: `${payMonth}-01`,
    period_end: `${payMonth}-15`,
    shortRange: '1st–15th',
    label: '1st Half (1st – 15th)',
  };
}

export function formatPeriodLabel(payMonth, payPeriod = 'H1') {
  const monthText = formatMonthLabel(payMonth);
  const { shortRange } = getPayPeriodRange(payMonth, payPeriod);
  return `${monthText} • ${shortRange}`;
}

/**
 * Client-side Haversine distance preview (mirrors backend/utils/haversine.js).
 */
export function previewHaversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const phi1 = toRad(Number(lat1));
  const phi2 = toRad(Number(lat2));
  const dPhi = toRad(Number(lat2) - Number(lat1));
  const dLambda = toRad(Number(lng2) - Number(lng1));
  const a =
    Math.sin(dPhi / 2) * Math.sin(dPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) * Math.sin(dLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(Math.min(1, Math.max(0, a))), Math.sqrt(1 - Math.min(1, Math.max(0, a))));
  return Math.round(R * c * 100) / 100;
}

export function getInitials(name) {
  if (!name) return 'HF';
  const parts = String(name).trim().split(/\s+/);
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}
