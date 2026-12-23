const express = require('express');
const router = express.Router();
const reportController = require('../controllers/reportController');
const { auth } = require('../middleware/auth');
const { requireStaffOrAdmin } = require('../middleware/rbac');
const { aiLimiter } = require('../middleware/rateLimiter');

router.use(auth, requireStaffOrAdmin);

router.get('/', reportController.getReports);
router.get('/export-pdf', aiLimiter, reportController.exportPdf);
router.get('/export-xlsx', aiLimiter, reportController.exportXlsx);
router.get('/export-csv', aiLimiter, reportController.exportCsv);

module.exports = router;
