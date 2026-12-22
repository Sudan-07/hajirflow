const express = require('express');
const router = express.Router();
const { getAdminDashboard, getStaffDashboard } = require('../controllers/dashboardController');
const { verifyToken, requireAdmin } = require('../middleware/auth');

router.use(verifyToken);

router.get('/admin', requireAdmin, getAdminDashboard);
router.get('/staff', getStaffDashboard);

module.exports = router;
