const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');

function signToken(user) {
  return jwt.sign(
    {
      user_id: user.user_id,
      role: user.role,
      emp_code: user.emp_code,
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

/**
 * POST /api/auth/login
 */
async function login(req, res) {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    const errors = {};
    if (!email) {
      errors.email = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = 'Please enter a valid email address.';
    }
    if (!password) {
      errors.password = 'Password is required.';
    } else if (password.length < 4) {
      errors.password = 'Password must be at least 4 characters.';
    }

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Please fix the highlighted fields.',
        errors,
      });
    }

    const [rows] = await pool.execute(
      `SELECT u.user_id, u.emp_code, u.full_name, u.email, u.password_hash, u.phone,
              u.gender, u.role, u.dept_id, d.dept_name, u.designation, u.basic_salary,
              u.contribution_scheme, u.join_date, u.status
       FROM users u
       LEFT JOIN departments d ON u.dept_id = d.dept_id
       WHERE u.email = ? LIMIT 1`,
      [email]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    const user = rows[0];
    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    if (user.status !== 'active') {
      return res.status(403).json({
        success: false,
        message: 'Your account has been deactivated. Please contact HR.',
      });
    }

    const token = signToken(user);
    delete user.password_hash;

    return res.json({
      success: true,
      message: `Welcome back, ${user.full_name}!`,
      data: {
        token,
        user,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({
      success: false,
      message: 'Server error while signing in. Please try again.',
    });
  }
}

/**
 * GET /api/auth/me
 */
async function getMe(req, res) {
  return res.json({
    success: true,
    data: req.user,
  });
}

/**
 * PUT /api/auth/change-password (Protected: verifyToken)
 * Accepts either camelCase (currentPassword, newPassword, confirmPassword)
 * or snake_case (current_password, new_password, confirm_password).
 */
async function changePassword(req, res) {
  try {
    const currentPassword = String(
      req.body.currentPassword ?? req.body.current_password ?? ''
    );
    const newPassword = String(
      req.body.newPassword ?? req.body.new_password ?? ''
    );
    const confirmPassword =
      req.body.confirmPassword !== undefined
        ? String(req.body.confirmPassword)
        : req.body.confirm_password !== undefined
          ? String(req.body.confirm_password)
          : undefined;

    const errors = {};
    if (!currentPassword) {
      errors.currentPassword = 'Current password is required.';
    }
    if (!newPassword) {
      errors.newPassword = 'New password is required.';
    } else if (newPassword.length < 6) {
      errors.newPassword = 'New password must be at least 6 characters.';
    } else if (currentPassword && newPassword === currentPassword) {
      errors.newPassword = 'New password must be different from your current password.';
    }
    if (confirmPassword !== undefined && confirmPassword !== newPassword) {
      errors.confirmPassword = 'Passwords do not match.';
    }

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Please fix the highlighted fields.',
        errors,
      });
    }

    const [rows] = await pool.execute(
      'SELECT password_hash FROM users WHERE user_id = ? LIMIT 1',
      [req.user.user_id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    const valid = await bcrypt.compare(currentPassword, rows[0].password_hash);
    if (!valid) {
      return res.status(400).json({
        success: false,
        message: 'Current password is incorrect.',
        errors: { currentPassword: 'Current password is incorrect.' },
      });
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    await pool.execute('UPDATE users SET password_hash = ? WHERE user_id = ?', [
      newHash,
      req.user.user_id,
    ]);

    return res.json({
      success: true,
      message: 'Password updated successfully.',
    });
  } catch (err) {
    console.error('Change password error:', err);
    return res.status(500).json({ success: false, message: 'Failed to update password.' });
  }
}

module.exports = { login, getMe, changePassword };
