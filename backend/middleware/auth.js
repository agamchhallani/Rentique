const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const logger = require('../utils/logger');

const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');

async function auth(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        error: 'AUTH_REQUIRED',
        message: 'Authentication token missing or invalid format. Please log in.'
      });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });

    // Attach decoded token metadata
    req.user = decoded;

    // Optionally populate live user record if DB is connected
    if (decoded.userId && User.db && User.db.readyState === 1) {
      try {
        const user = mongoose.Types.ObjectId.isValid(String(decoded.userId))
          ? await User.findById(decoded.userId).select('-otpHash -passwordHash')
          : (decoded.email ? await User.findOne({ email: String(decoded.email).toLowerCase() }).select('-otpHash -passwordHash') : null);
        if (user) {
          req.user = user;
        }
      } catch (dbErr) {
        logger.warn('Optional auth user DB lookup skipped:', dbErr.message);
      }
    }

    next();
  } catch (error) {
    logger.warn('JWT verification failed:', error.message);
    return res.status(401).json({
      success: false,
      error: 'INVALID_TOKEN',
      message: 'Session has expired or token is invalid. Please log in again.'
    });
  }
}

// Middleware for optional auth (e.g. checkout or quoting where guest is allowed)
function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }

  try {
    const token = authHeader.split(' ')[1];
    req.user = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
  } catch (e) {
    // Ignore invalid token on optional auth
  }
  next();
}

module.exports = {
  auth,
  optionalAuth,
  JWT_SECRET
};
