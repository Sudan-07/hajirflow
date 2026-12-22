const { pool } = require('../config/db');

/**
 * GET /api/departments
 * Returns all departments with active and total staff counts.
 */
async function listDepartments(req, res) {
  try {
    const [rows] = await pool.execute(
      `SELECT d.dept_id, d.dept_name, d.description, d.created_at,
              COUNT(u.user_id) AS total_staff,
              SUM(CASE WHEN u.status = 'active' THEN 1 ELSE 0 END) AS active_staff
       FROM departments d
       LEFT JOIN users u ON d.dept_id = u.dept_id
       GROUP BY d.dept_id
       ORDER BY d.dept_name ASC`
    );

    const departments = rows.map((row) => ({
      ...row,
      total_staff: Number(row.total_staff) || 0,
      active_staff: Number(row.active_staff) || 0,
    }));

    return res.json({ success: true, data: departments });
  } catch (err) {
    console.error('List departments error:', err);
    return res.status(500).json({ success: false, message: 'Failed to fetch departments.' });
  }
}

/**
 * POST /api/departments (Admin)
 */
async function createDepartment(req, res) {
  try {
    const deptName = String(req.body.dept_name || '').trim();
    const description = String(req.body.description || '').trim();

    if (!deptName) {
      return res.status(400).json({
        success: false,
        message: 'Department name is required.',
        errors: { dept_name: 'Department name is required.' },
      });
    }
    if (deptName.length > 100) {
      return res.status(400).json({
        success: false,
        message: 'Department name must be 100 characters or fewer.',
        errors: { dept_name: 'Maximum 100 characters allowed.' },
      });
    }

    const [result] = await pool.execute(
      'INSERT INTO departments (dept_name, description) VALUES (?, ?)',
      [deptName, description || null]
    );

    const [rows] = await pool.execute(
      'SELECT * FROM departments WHERE dept_id = ? LIMIT 1',
      [result.insertId]
    );

    return res.status(201).json({
      success: true,
      message: `Department "${deptName}" created successfully.`,
      data: { ...rows[0], total_staff: 0, active_staff: 0 },
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        message: 'A department with this name already exists.',
        errors: { dept_name: 'Department name already exists.' },
      });
    }
    console.error('Create department error:', err);
    return res.status(500).json({ success: false, message: 'Failed to create department.' });
  }
}

/**
 * PUT /api/departments/:id (Admin)
 */
async function updateDepartment(req, res) {
  try {
    const deptId = Number(req.params.id);
    const deptName = String(req.body.dept_name || '').trim();
    const description = String(req.body.description || '').trim();

    if (!deptId) {
      return res.status(400).json({ success: false, message: 'Invalid department ID.' });
    }
    if (!deptName) {
      return res.status(400).json({
        success: false,
        message: 'Department name is required.',
        errors: { dept_name: 'Department name is required.' },
      });
    }

    const [existing] = await pool.execute(
      'SELECT dept_id FROM departments WHERE dept_id = ? LIMIT 1',
      [deptId]
    );
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Department not found.' });
    }

    await pool.execute(
      'UPDATE departments SET dept_name = ?, description = ? WHERE dept_id = ?',
      [deptName, description || null, deptId]
    );

    const [rows] = await pool.execute(
      `SELECT d.*, COUNT(u.user_id) AS total_staff,
              SUM(CASE WHEN u.status = 'active' THEN 1 ELSE 0 END) AS active_staff
       FROM departments d
       LEFT JOIN users u ON d.dept_id = u.dept_id
       WHERE d.dept_id = ?
       GROUP BY d.dept_id`,
      [deptId]
    );

    return res.json({
      success: true,
      message: `Department "${deptName}" updated successfully.`,
      data: {
        ...rows[0],
        total_staff: Number(rows[0].total_staff) || 0,
        active_staff: Number(rows[0].active_staff) || 0,
      },
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        message: 'Another department with this name already exists.',
        errors: { dept_name: 'Department name already exists.' },
      });
    }
    console.error('Update department error:', err);
    return res.status(500).json({ success: false, message: 'Failed to update department.' });
  }
}

/**
 * DELETE /api/departments/:id (Admin)
 */
async function deleteDepartment(req, res) {
  try {
    const deptId = Number(req.params.id);
    if (!deptId) {
      return res.status(400).json({ success: false, message: 'Invalid department ID.' });
    }

    const [result] = await pool.execute('DELETE FROM departments WHERE dept_id = ?', [
      deptId,
    ]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Department not found.' });
    }

    return res.json({
      success: true,
      message: 'Department deleted successfully. Assigned staff were unassigned.',
    });
  } catch (err) {
    console.error('Delete department error:', err);
    return res.status(500).json({ success: false, message: 'Failed to delete department.' });
  }
}

module.exports = {
  listDepartments,
  createDepartment,
  updateDepartment,
  deleteDepartment,
};
