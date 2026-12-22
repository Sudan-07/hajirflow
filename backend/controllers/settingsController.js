const { pool } = require('../config/db');

const VALID_SCHEMES = ['PF', 'SSF', 'NONE'];

function normalizeSettings(s) {
  return {
    ...s,
    latitude: Number(s.latitude),
    longitude: Number(s.longitude),
    allowed_radius_meters: Number(s.allowed_radius_meters),
    grace_minutes: Number(s.grace_minutes),
    default_contribution_scheme: s.default_contribution_scheme || 'PF',
    pf_employee_rate: Number(s.pf_employee_rate ?? 10),
    pf_employer_rate: Number(s.pf_employer_rate ?? 10),
    gratuity_rate: Number(s.gratuity_rate ?? 8.33),
    ssf_employee_rate: Number(s.ssf_employee_rate ?? 11),
    ssf_employer_rate: Number(s.ssf_employer_rate ?? 20),
  };
}

/**
 * GET /api/settings
 */
async function getOfficeSettings(req, res) {
  try {
    const [rows] = await pool.execute(
      'SELECT * FROM office_settings ORDER BY setting_id ASC LIMIT 1'
    );
    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Office settings have not been configured yet.',
      });
    }

    return res.json({
      success: true,
      data: normalizeSettings(rows[0]),
    });
  } catch (err) {
    console.error('Get office settings error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load office settings.' });
  }
}

/**
 * PUT /api/settings (Admin)
 */
async function updateOfficeSettings(req, res) {
  try {
    const officeName = String(req.body.office_name || '').trim();
    const latitude = Number(req.body.latitude);
    const longitude = Number(req.body.longitude);
    const allowedRadius = Number(req.body.allowed_radius_meters);
    const shiftStart = String(req.body.shift_start || '').trim();
    const shiftEnd = String(req.body.shift_end || '').trim();
    const graceMinutes = Number(req.body.grace_minutes);

    const defaultScheme = VALID_SCHEMES.includes(req.body.default_contribution_scheme)
      ? req.body.default_contribution_scheme
      : 'PF';
    const pfEmployeeRate = req.body.pf_employee_rate !== undefined ? Number(req.body.pf_employee_rate) : 10;
    const pfEmployerRate = req.body.pf_employer_rate !== undefined ? Number(req.body.pf_employer_rate) : 10;
    const gratuityRate = req.body.gratuity_rate !== undefined ? Number(req.body.gratuity_rate) : 8.33;
    const ssfEmployeeRate = req.body.ssf_employee_rate !== undefined ? Number(req.body.ssf_employee_rate) : 11;
    const ssfEmployerRate = req.body.ssf_employer_rate !== undefined ? Number(req.body.ssf_employer_rate) : 20;

    const errors = {};
    if (!officeName) errors.office_name = 'Office name is required.';
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
      errors.latitude = 'Latitude must be between -90 and 90.';
    }
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      errors.longitude = 'Longitude must be between -180 and 180.';
    }
    if (!Number.isFinite(allowedRadius) || allowedRadius < 10 || allowedRadius > 50000) {
      errors.allowed_radius_meters = 'Allowed radius must be between 10 and 50,000 meters.';
    }
    if (!/^\d{2}:\d{2}(:\d{2})?$/.test(shiftStart)) {
      errors.shift_start = 'Enter a valid shift start time (HH:MM).';
    }
    if (!/^\d{2}:\d{2}(:\d{2})?$/.test(shiftEnd)) {
      errors.shift_end = 'Enter a valid shift end time (HH:MM).';
    }
    if (!Number.isFinite(graceMinutes) || graceMinutes < 0 || graceMinutes > 120) {
      errors.grace_minutes = 'Grace minutes must be between 0 and 120.';
    }

    const rateChecks = [
      ['pf_employee_rate', pfEmployeeRate],
      ['pf_employer_rate', pfEmployerRate],
      ['gratuity_rate', gratuityRate],
      ['ssf_employee_rate', ssfEmployeeRate],
      ['ssf_employer_rate', ssfEmployerRate],
    ];
    for (const [key, val] of rateChecks) {
      if (!Number.isFinite(val) || val < 0 || val > 50) {
        errors[key] = 'Rate must be between 0% and 50%.';
      }
    }

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Please correct the highlighted fields.',
        errors,
      });
    }

    const normalizedStart = shiftStart.length === 5 ? `${shiftStart}:00` : shiftStart;
    const normalizedEnd = shiftEnd.length === 5 ? `${shiftEnd}:00` : shiftEnd;

    const [existing] = await pool.execute(
      'SELECT setting_id FROM office_settings ORDER BY setting_id ASC LIMIT 1'
    );

    if (existing.length === 0) {
      await pool.execute(
        `INSERT INTO office_settings
          (office_name, latitude, longitude, allowed_radius_meters, shift_start, shift_end, grace_minutes,
           default_contribution_scheme, pf_employee_rate, pf_employer_rate, gratuity_rate, ssf_employee_rate, ssf_employer_rate)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          officeName,
          latitude,
          longitude,
          Math.round(allowedRadius),
          normalizedStart,
          normalizedEnd,
          Math.round(graceMinutes),
          defaultScheme,
          pfEmployeeRate,
          pfEmployerRate,
          gratuityRate,
          ssfEmployeeRate,
          ssfEmployerRate,
        ]
      );
    } else {
      await pool.execute(
        `UPDATE office_settings
         SET office_name = ?, latitude = ?, longitude = ?, allowed_radius_meters = ?,
             shift_start = ?, shift_end = ?, grace_minutes = ?,
             default_contribution_scheme = ?, pf_employee_rate = ?, pf_employer_rate = ?,
             gratuity_rate = ?, ssf_employee_rate = ?, ssf_employer_rate = ?
         WHERE setting_id = ?`,
        [
          officeName,
          latitude,
          longitude,
          Math.round(allowedRadius),
          normalizedStart,
          normalizedEnd,
          Math.round(graceMinutes),
          defaultScheme,
          pfEmployeeRate,
          pfEmployerRate,
          gratuityRate,
          ssfEmployeeRate,
          ssfEmployerRate,
          existing[0].setting_id,
        ]
      );
    }

    const [updated] = await pool.execute(
      'SELECT * FROM office_settings ORDER BY setting_id ASC LIMIT 1'
    );

    return res.json({
      success: true,
      message: 'Office geofence, shift, and statutory Labour Act rates saved successfully.',
      data: normalizeSettings(updated[0]),
    });
  } catch (err) {
    console.error('Update office settings error:', err);
    return res.status(500).json({ success: false, message: 'Failed to save office settings.' });
  }
}

module.exports = { getOfficeSettings, updateOfficeSettings };
