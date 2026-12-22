/**
 * HajirFlow Core Algorithm #1: Haversine Geofence & Shift Classifier
 * -----------------------------------------------------------------
 * Computes great-circle distance between two latitude/longitude points
 * on Earth using the Haversine formula (mean Earth radius R = 6,371,000 m).
 *
 * Also handles:
 *  - Geofence validation against office allowed_radius_meters
 *  - Automatic check-in status classification ('Present' vs 'Late')
 *  - Check-out work hours, Half-Day detection, and Overtime calculation
 */

const { parseLocalDateTime } = require('./dateHelpers');

const EARTH_RADIUS_METERS = 6371000;

/**
 * Converts degrees to radians.
 * @param {number} degrees
 * @returns {number}
 */
function toRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

/**
 * Computes the great-circle distance in meters between two GPS coordinates.
 *
 * Formula:
 *   a = sin²(Δφ/2) + cos(φ1) * cos(φ2) * sin²(Δλ/2)
 *   c = 2 * atan2(√a, √(1−a))
 *   d = R * c
 *
 * @param {number|string} officeLat - Office latitude in decimal degrees
 * @param {number|string} officeLng - Office longitude in decimal degrees
 * @param {number|string} userLat - Staff GPS latitude in decimal degrees
 * @param {number|string} userLng - Staff GPS longitude in decimal degrees
 * @returns {number} Distance in meters, rounded to 2 decimal places
 */
function calculateDistanceMeters(officeLat, officeLng, userLat, userLng) {
  const lat1 = Number(officeLat);
  const lng1 = Number(officeLng);
  const lat2 = Number(userLat);
  const lng2 = Number(userLng);

  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lng1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lng2)
  ) {
    throw new Error('Invalid latitude or longitude coordinates.');
  }

  const phi1 = toRadians(lat1);
  const phi2 = toRadians(lat2);
  const deltaPhi = toRadians(lat2 - lat1);
  const deltaLambda = toRadians(lng2 - lng1);

  const sinHalfLat = Math.sin(deltaPhi / 2);
  const sinHalfLng = Math.sin(deltaLambda / 2);

  const a =
    sinHalfLat * sinHalfLat +
    Math.cos(phi1) * Math.cos(phi2) * sinHalfLng * sinHalfLng;

  // Clamp 'a' to [0, 1] to guard against floating-point overshoot
  const clampedA = Math.min(1, Math.max(0, a));
  const c = 2 * Math.atan2(Math.sqrt(clampedA), Math.sqrt(1 - clampedA));

  const distance = EARTH_RADIUS_METERS * c;
  return Math.round(distance * 100) / 100;
}

/**
 * Validates whether a user's coordinates lie within the office geofence radius.
 *
 * @param {object} params
 * @param {number} params.officeLat
 * @param {number} params.officeLng
 * @param {number} params.userLat
 * @param {number} params.userLng
 * @param {number} params.allowedRadiusMeters
 * @returns {{ allowed: boolean, distanceMeters: number, allowedRadiusMeters: number, message: string | null }}
 */
function evaluateGeofence({
  officeLat,
  officeLng,
  userLat,
  userLng,
  allowedRadiusMeters,
}) {
  const distanceMeters = calculateDistanceMeters(
    officeLat,
    officeLng,
    userLat,
    userLng
  );
  const radius = Number(allowedRadiusMeters);
  const allowed = distanceMeters <= radius;

  return {
    allowed,
    distanceMeters,
    allowedRadiusMeters: radius,
    message: allowed
      ? null
      : `Check-in denied: You are ${Math.round(distanceMeters)} meters away from office. Allowed radius is ${radius} meters.`,
  };
}

/**
 * Classifies check-in status based on shift_start and grace_minutes.
 *   - check-in time <= shift_start + grace_minutes  -> 'Present'
 *   - check-in time >  shift_start + grace_minutes  -> 'Late'
 *
 * @param {Date|string} checkInTime - Local Date or 'YYYY-MM-DD HH:MM:SS'
 * @param {string} shiftStart - MySQL TIME string 'HH:MM:SS' (e.g., '10:00:00')
 * @param {number} graceMinutes - Grace period in minutes (e.g., 15)
 * @returns {'Present' | 'Late'}
 */
function classifyCheckInStatus(checkInTime, shiftStart = '10:00:00', graceMinutes = 15) {
  const dt = parseLocalDateTime(checkInTime);
  const [shiftH, shiftM, shiftS = 0] = String(shiftStart).split(':').map(Number);

  const checkInTotalSeconds =
    dt.getHours() * 3600 + dt.getMinutes() * 60 + dt.getSeconds();
  const thresholdTotalSeconds =
    (shiftH || 0) * 3600 +
    (shiftM || 0) * 60 +
    (shiftS || 0) +
    Number(graceMinutes || 0) * 60;

  return checkInTotalSeconds <= thresholdTotalSeconds ? 'Present' : 'Late';
}

/**
 * Computes work_hours, overtime_hours, and Half-Day reclassification on check-out.
 *   - work_hours = (check_out - check_in) in hours
 *   - If work_hours < 4  -> status becomes 'Half-Day'
 *   - If work_hours > 8  -> overtime_hours = work_hours - 8
 *
 * @param {Date|string} checkInTime
 * @param {Date|string} checkOutTime
 * @param {string} currentStatus
 * @returns {{ workHours: number, overtimeHours: number, status: string }}
 */
function calculateCheckOutMetrics(checkInTime, checkOutTime, currentStatus = 'Present') {
  const inDt = parseLocalDateTime(checkInTime);
  const outDt = parseLocalDateTime(checkOutTime);

  const diffMs = outDt.getTime() - inDt.getTime();
  if (diffMs < 0) {
    throw new Error('Check-out time cannot be earlier than check-in time.');
  }

  const rawHours = diffMs / (1000 * 60 * 60);
  const workHours = Math.round(rawHours * 100) / 100;
  const overtimeHours =
    workHours > 8 ? Math.round((workHours - 8) * 100) / 100 : 0;

  const status = workHours < 4 ? 'Half-Day' : currentStatus;

  return {
    workHours,
    overtimeHours,
    status,
  };
}

module.exports = {
  EARTH_RADIUS_METERS,
  calculateDistanceMeters,
  evaluateGeofence,
  classifyCheckInStatus,
  calculateCheckOutMetrics,
};
