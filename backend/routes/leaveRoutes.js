const express = require('express');
const router = express.Router();
const {
  getLeaveBalance,
  applyLeave,
  getMyLeaves,
  cancelLeave,
  listLeaves,
  reviewLeave,
} = require('../controllers/leaveController');
const { verifyToken, requireAdmin } = require('../middleware/auth');

router.use(verifyToken);

// Leave balance (own for staff, optional ?user_id= for admin)
router.get('/balance', getLeaveBalance);

// Staff & Admin personal leave routes
router.post('/', applyLeave);
router.get('/my', getMyLeaves);
router.delete('/:id', cancelLeave);

// Admin leave approval routes
router.get('/', requireAdmin, listLeaves);
router.put('/:id/review', requireAdmin, reviewLeave);

module.exports = router;
