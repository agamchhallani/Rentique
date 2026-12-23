const express = require('express');
const router = express.Router();
const aiController = require('../controllers/aiController');
const { aiLimiter } = require('../middleware/rateLimiter');

router.post('/ai/assistant', aiLimiter, aiController.handleAssistant);
router.post('/ai/basket-builder', aiLimiter, aiController.handleBasketBuilder);
router.get('/analytics/demand-radar', aiController.getDemandRadar);
router.post('/demand-radar/unmet', aiLimiter, aiController.recordUnmetDemand);
router.get('/demand-radar/unmet', aiController.getUnmetDemand);
router.post('/ai/suggest-category', aiLimiter, aiController.suggestCategory);
router.post('/ai/categorize', aiLimiter, aiController.suggestCategory);

module.exports = router;
