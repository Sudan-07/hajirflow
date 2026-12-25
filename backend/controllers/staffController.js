const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');
const { isValidYMD, formatDateYMD } = require('../utils/dateHelpers');

const VALID_GENDERS = ['Male', 'Female', 'Other'];
const VALID_SCHEMES = ['PF', 'SSF', 'NONE'];

async function generateNextEmpCode() {
  const [rows] = await pool.execute(
    `SELECT emp_code FROM users WHERE emp_code LIKE 'EMP-%' ORDER BY user_id DESC`
  );
  let maxNum = 0;
  for (const r of rows) {
    const match = /^EMP-(\d+)$/i.exec(r.emp_code);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > maxNum) maxNum = num;
    }
  }
  return `EMP-${String(maxNum + 1).padStart(3, '0')}`;
}

async function listStaff(req, res) {
  try {
    const { search = '', dept_id = '', role = '', status = '', contribution_scheme = '' } = req.query;

    const conditions = [];
    const params = [];

    if (search.trim()) {
      const like = `%${search.trim()}%`;
      conditions.push('(u.full_name LIKE ? OR u.emp_code LIKE ? OR u.email LIKE ? OR u.designation LIKE ?)');
      params.push(like, like, like, like);
    }
    if (dept_id) {
      conditions.push('u.dept_id = ?');
      params.push(Number(dept_id));
    }
    if (role && ['admin', 'staff'].includes(role)) {
      conditions.push('u.role = ?');
      params.push(role);
    }
    if (status && ['active', 'inactive'].includes(status)) {
      conditions.push('u.status = ?');
      params.push(status);
    }
    if (contribution_scheme && VALID_SCHEMES.includes(contribution_scheme)) {
      conditions.push('u.contribution_scheme = ?');
      params.push(contribution_scheme);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [rows] = await pool.execute(
      `SELECT u.user_id, u.emp_code, u.full_name, u.email, u.phone, u.gender, u.role,
              u.dept_id, d.dept_name, u.designation, u.basic_salary,
              u.contribution_scheme, u.join_date, u.status, u.created_at
       FROM users u
       LEFT JOIN departments d ON u.dept_id = d.dept_id
       ${whereClause}
       ORDER BY u.user_id ASC`,
      params
    );

    const data = rows.map((r) => ({
      ...r,
      basic_salary: Number(r.basic_salary) || 0,
    }));

    return res.json({ success: true, data });
  } catch (err) {
    console.error('List staff error:', err);
    return res.status(500).json({ success: false, message: 'Failed to fetch staff records.' });
  }
}

async function getStaffById(req, res) {
  try {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid staff ID.' });
    }
    const [rows] = await pool.execute(
      `SELECT u.user_id, u.emp_code, u.full_name, u.email, u.phone, u.gender, u.role,
              u.dept_id, d.dept_name, u.designation, u.basic_salary,
              u.contribution_scheme, u.join_date, u.status, u.created_at
       FROM users u
       LEFT JOIN departments d ON u.dept_id = d.dept_id
       WHERE u.user_id = ? LIMIT 1`,
      [userId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Staff member not found.' });
    }
    return res.json({
      success: true,
      data: { ...rows[0], basic_salary: Number(rows[0].basic_salary) || 0 },
    });
  } catch (err) {
    console.error('Get staff error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load staff member.' });
  }
}

async function createStaff(req, res) {
  try {
    const fullName = String(req.body.full_name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const phone = String(req.body.phone || '').trim();
    const gender = VALID_GENDERS.includes(req.body.gender) ? req.body.gender : 'Male';
    const role = req.body.role === 'admin' ? 'admin' : 'staff';
    const deptId = req.body.dept_id ? Number(req.body.dept_id) : null;
    const designation = String(req.body.designation || '').trim();
    const basicSalary = Number(req.body.basic_salary);
    const contributionScheme = VALID_SCHEMES.includes(req.body.contribution_scheme)
      ? req.body.contribution_scheme
      : 'PF';
    const joinDate = req.body.join_date || formatDateYMD(new Date());
    const status = req.body.status === 'inactive' ? 'inactive' : 'active';

    const errors = {};
    if (!fullName) errors.full_name = 'Full name is required.';
    if (!email) {
      errors.email = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = 'Please enter a valid email address.';
    }
    if (!password) {
      errors.password = 'Initial password is required.';
    } else if (password.length < 6) {
      errors.password = 'Password must be at least 6 characters.';
    }
    if (phone && !/^[0-9+\-\s]{7,20}$/.test(phone)) {
      errors.phone = 'Enter a valid phone number.';
    }
    if (!designation) errors.designation = 'Designation is required.';
    if (Number.isNaN(basicSalary) || basicSalary < 0) {
      errors.basic_salary = 'Basic salary must be a valid non-negative number.';
    }
    if (!isValidYMD(joinDate)) {
      errors.join_date = 'Please select a valid join date.';
    }

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Please correct the highlighted fields.',
        errors,
      });
    }

    const empCode = await generateNextEmpCode();
    const passwordHash = await bcrypt.hash(password, 10);

    const [result] = await pool.execute(
      `INSERT INTO users
        (emp_code, full_name, email, password_hash, phone, gender, role, dept_id, designation, basic_salary, contribution_scheme, join_date, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        empCode,
        fullName,
        email,
        passwordHash,
        phone || null,
        gender,
        role,
        deptId,
        designation,
        basicSalary,
        contributionScheme,
        joinDate,
        status,
      ]
    );

    const [rows] = await pool.execute(
      `SELECT u.user_id, u.emp_code, u.full_name, u.email, u.phone, u.gender, u.role,
              u.dept_id, d.dept_name, u.designation, u.basic_salary,
              u.contribution_scheme, u.join_date, u.status, u.created_at
       FROM users u
       LEFT JOIN departments d ON u.dept_id = d.dept_id
       WHERE u.user_id = ? LIMIT 1`,
      [result.insertId]
    );

    return res.status(201).json({
      success: true,
      message: `Staff member ${fullName} (${empCode}) added successfully.`,
      data: { ...rows[0], basic_salary: Number(rows[0].basic_salary) || 0 },
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        message: 'A user with this email address already exists.',
        errors: { email: 'Email address is already registered.' },
      });
    }
    if (err.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).json({
        success: false,
        message: 'Selected department does not exist.',
        errors: { dept_id: 'Please select a valid department.' },
      });
    }
    console.error('Create staff error:', err);
    return res.status(500).json({ success: false, message: 'Failed to create staff member.' });
  }
}

async function updateStaff(req, res) {
  try {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid staff ID.' });
    }

    const [existingRows] = await pool.execute(
      'SELECT * FROM users WHERE user_id = ? LIMIT 1',
      [userId]
    );
    if (existingRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Staff member not found.' });
    }

    const prev = existingRows[0];
    const fullName = String(req.body.full_name ?? prev.full_name).trim();
    const email = String(req.body.email ?? prev.email).trim().toLowerCase();
    const phone = String(req.body.phone ?? prev.phone ?? '').trim();
    const gender = VALID_GENDERS.includes(req.body.gender) ? req.body.gender : prev.gender || 'Male';
    const role = ['admin', 'staff'].includes(req.body.role) ? req.body.role : prev.role;
    const deptId = req.body.dept_id === '' || req.body.dept_id === null
      ? null
      : req.body.dept_id !== undefined
        ? Number(req.body.dept_id)
        : prev.dept_id;
    const designation = String(req.body.designation ?? prev.designation ?? '').trim();
    const basicSalary =
      req.body.basic_salary !== undefined
        ? Number(req.body.basic_salary)
        : Number(prev.basic_salary);
    const contributionScheme = VALID_SCHEMES.includes(req.body.contribution_scheme)
      ? req.body.contribution_scheme
      : prev.contribution_scheme || 'PF';
    const joinDate = req.body.join_date || prev.join_date;
    const status = ['active', 'inactive'].includes(req.body.status) ? req.body.status : prev.status;
    const newPassword = req.body.password ? String(req.body.password) : '';

    const errors = {};
    if (!fullName) errors.full_name = 'Full name is required.';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = 'Please enter a valid email address.';
    }
    if (newPassword && newPassword.length < 6) {
      errors.password = 'New password must be at least 6 characters.';
    }
    if (!designation) errors.designation = 'Designation is required.';
    if (Number.isNaN(basicSalary) || basicSalary < 0) {
      errors.basic_salary = 'Basic salary must be a non-negative number.';
    }
    if (joinDate && !isValidYMD(joinDate)) {
      errors.join_date = 'Please select a valid join date.';
    }

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Please correct the highlighted fields.',
        errors,
      });
    }

    const isSelf = userId === req.user.user_id;
    if (isSelf && prev.role === 'admin' && role !== 'admin') {
      return res.status(400).json({
        success: false,
        message: 'You cannot downgrade your own admin role.',
        errors: { role: 'You cannot downgrade your own admin role.' },
      });
    }
    if (isSelf && status === 'inactive') {
      return res.status(400).json({
        success: false,
        message: 'You cannot deactivate your own admin account.',
        errors: { status: 'You cannot deactivate your own account.' },
      });
    }

    if (newPassword) {
      const hash = await bcrypt.hash(newPassword, 10);
      await pool.execute(
        `UPDATE users
         SET full_name = ?, email = ?, password_hash = ?, phone = ?, gender = ?, role = ?,
             dept_id = ?, designation = ?, basic_salary = ?, contribution_scheme = ?, join_date = ?, status = ?
         WHERE user_id = ?`,
        [fullName, email, hash, phone || null, gender, role, deptId, designation, basicSalary, contributionScheme, joinDate, status, userId]
      );
    } else {
      await pool.execute(
        `UPDATE users
         SET full_name = ?, email = ?, phone = ?, gender = ?, role = ?,
             dept_id = ?, designation = ?, basic_salary = ?, contribution_scheme = ?, join_date = ?, status = ?
         WHERE user_id = ?`,
        [fullName, email, phone || null, gender, role, deptId, designation, basicSalary, contributionScheme, joinDate, status, userId]
      );
    }

    const [rows] = await pool.execute(
      `SELECT u.user_id, u.emp_code, u.full_name, u.email, u.phone, u.gender, u.role,
              u.dept_id, d.dept_name, u.designation, u.basic_salary,
              u.contribution_scheme, u.join_date, u.status, u.created_at
       FROM users u
       LEFT JOIN departments d ON u.dept_id = d.dept_id
       WHERE u.user_id = ? LIMIT 1`,
      [userId]
    );

    return res.json({
      success: true,
      message: `Staff record for ${fullName} updated successfully.`,
      data: { ...rows[0], basic_salary: Number(rows[0].basic_salary) || 0 },
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        message: 'Another user with this email already exists.',
        errors: { email: 'Email address is already in use.' },
      });
    }
    console.error('Update staff error:', err);
    return res.status(500).json({ success: false, message: 'Failed to update staff member.' });
  }
}

async function deleteStaff(req, res) {
  try {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid staff ID.' });
    }
    if (userId === req.user.user_id) {
      return res.status(400).json({
        success: false,
        message: 'You cannot delete your own logged-in account.',
      });
    }

    const [result] = await pool.execute('DELETE FROM users WHERE user_id = ?', [userId]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Staff member not found.' });
    }

    return res.json({
      success: true,
      message: 'Staff member and associated records deleted successfully.',
    });
  } catch (err) {
    console.error('Delete staff error:', err);
    return res.status(500).json({ success: false, message: 'Failed to delete staff member.' });
  }
}

module.exports = {
  listStaff,
  getStaffById,
  createStaff,
  updateStaff,
  deleteStaff,
};
