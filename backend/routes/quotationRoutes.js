const express = require('express');
const router = express.Router();
const quotationController = require('../controllers/quotationController');
const { optionalAuth } = require('../middleware/auth');

router.post('/', optionalAuth, quotationController.createQuotation);
router.post('/create', optionalAuth, quotationController.createQuotation);
router.get('/:id', optionalAuth, quotationController.getQuotationById);

module.exports = router;
