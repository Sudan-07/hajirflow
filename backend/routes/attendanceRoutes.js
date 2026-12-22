const express = require('express');
const router = express.Router();
const {
  checkIn,
  checkOut,
  getMyTodayStatus,
  getMyAttendance,
  listAttendance,
  manualOverride,
  exportAttendanceCSV,
} = require('../controllers/attendanceController');
const { verifyToken, requireAdmin } = require('../middleware/auth');

router.use(verifyToken);

// Staff & Admin personal attendance routes
router.post('/check-in', checkIn);
router.post('/check-out', checkOut);
router.get('/today', getMyTodayStatus);
router.get('/my', getMyAttendance);

// Admin attendance monitoring routes
router.get('/export', requireAdmin, exportAttendanceCSV);
router.post('/manual', requireAdmin, manualOverride);
router.get('/', requireAdmin, listAttendance);

module.exports = router;
