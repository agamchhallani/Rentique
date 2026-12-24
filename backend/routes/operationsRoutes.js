const express = require('express');
const router = express.Router();
const operationsController = require('../controllers/operationsController');
const { auth } = require('../middleware/auth');
const { requireStaffOrAdmin } = require('../middleware/rbac');

router.use(auth, requireStaffOrAdmin);

router.get('/', operationsController.getOperationsHub);
router.post('/confirm/:id', operationsController.confirmPendingHold);
router.post('/cancel/:id', operationsController.cancelOrderHold);
router.post('/pickup/:id', operationsController.confirmPickup);
router.post('/return/:id', operationsController.processReturn);
router.post('/complete-turnaround/:unitId', operationsController.completeTurnaround);
router.post('/dispatch', operationsController.quickDispatch);

module.exports = router;
