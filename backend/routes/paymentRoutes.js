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
router.post('/youpi/verify', auth, paymentLimiter, paymentController.verifyYoupiPayment);
router.post('/youpi/demo-simulate', auth, paymentLimiter, paymentController.simulateYoupiDemoPayment);
router.post('/youpi/webhook', paymentLimiter, paymentController.handleYoupiWebhook);

module.exports = router;
