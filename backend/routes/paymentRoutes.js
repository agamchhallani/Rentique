const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');
const { getYoupiConfig } = require('../config/youpi');
const { auth } = require('../middleware/auth');
const { paymentLimiter } = require('../middleware/rateLimiter');

router.get('/config', (req, res) => {
  res.json({
    success: true,
    gateway: 'YOUPI_PG',
    currency: 'INR',
    youpi: getYoupiConfig()
  });
});

router.post('/youpi/create-session', auth, paymentLimiter, paymentController.createYoupiPaymentSession);
router.get('/youpi/session/:sessionId', auth, paymentController.getYoupiSessionStatus);
router.post('/youpi/verify', auth, paymentController.verifyYoupiPayment);
router.post('/youpi/demo-simulate', auth, paymentController.simulateYoupiDemoPayment);
router.post('/youpi/webhook', paymentController.handleYoupiWebhook);

module.exports = router;
