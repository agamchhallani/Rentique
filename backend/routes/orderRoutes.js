const express = require('express');
const router = express.Router();
const orderController = require('../controllers/orderController');
const reportController = require('../controllers/reportController');
const { auth, optionalAuth } = require('../middleware/auth');

router.get('/customer/dashboard', optionalAuth, orderController.getCustomerDashboard);
router.get('/customer/rentals', optionalAuth, orderController.getCustomerDashboard);
router.post('/customer/rentals/:id/pay-balance', auth, orderController.payCustomerBalance);
router.post('/customer/rentals/:id/pay-late-fee', auth, orderController.payCustomerLateFee);
router.post('/customer/settings/reminder-lead-time', auth, orderController.saveReminderLeadTime);
router.get('/admin/stats', reportController.getAdminStats);
router.post('/orders/:id/extend', auth, orderController.extendOrder);
router.get('/orders/:id/contract-pdf', auth, orderController.getOrderContract);
router.get('/orders/:id/handover-slip', auth, orderController.getOrderHandoverSlip);

module.exports = router;
