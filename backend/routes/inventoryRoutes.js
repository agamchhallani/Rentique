const express = require('express');
const router = express.Router();
const productController = require('../controllers/productController');
const { auth } = require('../middleware/auth');
const { requireStaffOrAdmin } = require('../middleware/rbac');

router.use(auth, requireStaffOrAdmin);

router.get('/', productController.getAdminInventory);
router.get('/calendar', productController.getAdminCalendar);
router.post('/products', productController.createAdminProduct);
router.put('/products/:id', productController.updateAdminProduct);
router.put('/products/:productId/buffer', productController.updateProductBuffer);
router.get('/units', productController.getAdminUnits);
router.put('/units/:unitId/status', productController.updateUnitStatus);

module.exports = router;
