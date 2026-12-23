const express = require('express');
const router = express.Router();
const productController = require('../controllers/productController');
const { auth } = require('../middleware/auth');
const { requireStaffOrAdmin } = require('../middleware/rbac');

router.get('/categories', productController.getCategories);
router.get('/products', productController.getProducts);
router.get('/products/:id', productController.getProductById);
router.get('/products/:id/availability', productController.checkProductAvailability);
router.post('/products/check-availability', (req, res, next) => {
  req.params.id = req.body.productId || req.body.id;
  req.query.startDate = req.body.startDate;
  req.query.endDate = req.body.endDate;
  req.query.quantity = req.body.quantity || 1;
  productController.checkProductAvailability(req, res, next);
});
router.get('/products/:id/calendar', productController.getProductCalendar);
router.post('/admin/products', auth, requireStaffOrAdmin, productController.createAdminProduct);

module.exports = router;
