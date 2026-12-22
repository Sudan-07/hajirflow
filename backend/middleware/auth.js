const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');

/**
 * Verifies the Bearer JWT token in the Authorization header and attaches
 * the active user record from MySQL to req.user.
 */
async function verifyToken(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Please log in to continue.',
      });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Invalid authentication token.',
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const [rows] = await pool.execute(
      `SELECT u.user_id, u.emp_code, u.full_name, u.email, u.phone, u.gender, u.role,
              u.dept_id, d.dept_name, u.designation, u.basic_salary,
              u.contribution_scheme, u.join_date, u.status
       FROM users u
       LEFT JOIN departments d ON u.dept_id = d.dept_id
       WHERE u.user_id = ? LIMIT 1`,
      [decoded.user_id]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Account not found. Please log in again.',
      });
    }

    const user = rows[0];
    if (user.status !== 'active') {
      return res.status(403).json({
        success: false,
        message: 'Your account is inactive. Please contact HR administration.',
      });
    }

    req.user = user;
    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Your session has expired. Please log in again.',
      });
    }
    return res.status(401).json({
      success: false,
      message: 'Invalid or tampered token. Please log in again.',
    });
  }
}

/**
 * Restricts route access to users with the 'admin' role.
 * Must be placed after verifyToken.
 */
function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Access denied. Administrator privileges are required.',
    });
  }
  return next();
}

module.exports = { verifyToken, requireAdmin };
