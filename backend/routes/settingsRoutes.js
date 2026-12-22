const express = require('express');
const router = express.Router();
const { getOfficeSettings, updateOfficeSettings } = require('../controllers/settingsController');
const { verifyToken, requireAdmin } = require('../middleware/auth');

router.use(verifyToken);

router.get('/', getOfficeSettings);
router.put('/', requireAdmin, updateOfficeSettings);

module.exports = router;
