const express = require('express');
const router = express.Router();
const pricingController = require('../controllers/pricingController');
const { auth } = require('../middleware/auth');
const { requireStaffOrAdmin } = require('../middleware/rbac');

router.post('/pricing/calculate', pricingController.calculatePreview);
router.post('/admin/pricing/calculate-preview', auth, requireStaffOrAdmin, pricingController.calculatePreview);
router.get('/admin/pricelists/overview', auth, requireStaffOrAdmin, pricingController.getPricelistsOverview);
router.post('/admin/pricelists', auth, requireStaffOrAdmin, pricingController.createPricelist);
router.put('/admin/pricelists/:id', auth, requireStaffOrAdmin, pricingController.updatePricelist);
router.post('/admin/pricelists/:id/duplicate', auth, requireStaffOrAdmin, pricingController.duplicatePricelist);
router.put('/admin/pricelists/:id/status', auth, requireStaffOrAdmin, pricingController.togglePricelistStatus);
router.post('/admin/rules', auth, requireStaffOrAdmin, pricingController.createDiscountRule);
router.put('/admin/rules/:id', auth, requireStaffOrAdmin, pricingController.updateDiscountRule);
router.delete('/admin/rules/:id', auth, requireStaffOrAdmin, pricingController.deleteDiscountRule);

module.exports = router;
