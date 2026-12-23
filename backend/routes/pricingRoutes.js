const express = require('express');
const router = express.Router();
const pricingController = require('../controllers/pricingController');

router.post('/pricing/calculate', pricingController.calculatePreview);
router.post('/admin/pricing/calculate-preview', pricingController.calculatePreview);
router.get('/admin/pricelists/overview', pricingController.getPricelistsOverview);
router.post('/admin/pricelists', pricingController.createPricelist);
router.put('/admin/pricelists/:id', pricingController.updatePricelist);
router.post('/admin/pricelists/:id/duplicate', pricingController.duplicatePricelist);
router.put('/admin/pricelists/:id/status', pricingController.togglePricelistStatus);
router.post('/admin/rules', pricingController.createDiscountRule);
router.put('/admin/rules/:id', pricingController.updateDiscountRule);
router.delete('/admin/rules/:id', pricingController.deleteDiscountRule);

module.exports = router;
