const express = require('express');
const router = express.Router();
const {
  generateMonthlyPayroll,
  listPayrolls,
  getMyPayrolls,
  getPayrollById,
  updatePaymentStatus,
} = require('../controllers/payrollController');
const { verifyToken, requireAdmin } = require('../middleware/auth');

router.use(verifyToken);

// Personal payslip routes
router.get('/my', getMyPayrolls);

// Admin payroll management routes
router.post('/generate', requireAdmin, generateMonthlyPayroll);
router.get('/', requireAdmin, listPayrolls);
router.put('/:id/status', requireAdmin, updatePaymentStatus);

// Shared single payslip view (RBAC checked inside controller)
router.get('/:id', getPayrollById);

module.exports = router;
