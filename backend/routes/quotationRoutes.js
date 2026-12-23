const express = require('express');
const router = express.Router();
const quotationController = require('../controllers/quotationController');
const { optionalAuth } = require('../middleware/auth');
const { aiLimiter } = require('../middleware/rateLimiter');

router.post('/', aiLimiter, optionalAuth, quotationController.createQuotation);
router.post('/create', aiLimiter, optionalAuth, quotationController.createQuotation);
router.get('/:id', optionalAuth, quotationController.getQuotationById);

module.exports = router;
