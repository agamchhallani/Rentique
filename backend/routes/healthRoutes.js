const express = require('express');
const router = express.Router();

router.get('/health', (req, res) => {
  res.json({
    status: 'online',
    service: 'RentFlow Luxe REST Backend',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development'
  });
});

module.exports = router;
