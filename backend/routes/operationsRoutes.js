const express = require('express');
const router = express.Router();
const operationsController = require('../controllers/operationsController');

router.get('/', operationsController.getOperationsHub);
router.post('/pickup/:id', operationsController.confirmPickup);
router.post('/return/:id', operationsController.processReturn);
router.post('/complete-turnaround/:unitId', operationsController.completeTurnaround);
router.post('/dispatch', operationsController.quickDispatch);

module.exports = router;
