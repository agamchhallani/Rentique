const express = require('express');
const router = express.Router();
const reportController = require('../controllers/reportController');
const { aiLimiter } = require('../middleware/rateLimiter');

router.get('/', reportController.getReports);
router.get('/export-pdf', aiLimiter, reportController.exportPdf);
router.get('/export-xlsx', aiLimiter, reportController.exportXlsx);
router.get('/export-csv', aiLimiter, reportController.exportCsv);

module.exports = router;
