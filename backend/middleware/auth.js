const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const logger = require('../utils/logger');

const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
if (!process.env.JWT_SECRET && process.env.NODE_ENV === 'production') {
  logger.warn('⚠️ JWT_SECRET is not set in production; ephemeral key generated at startup.');
}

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
    if (!token || token.length > 4096) {
      return res.status(401).json({
        success: false,
        error: 'INVALID_TOKEN',
        message: 'Session has expired or token is invalid. Please log in again.'
      });
    }
    const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    if (!decoded || (!decoded.userId && !decoded.email)) {
      return res.status(401).json({
        success: false,
        error: 'INVALID_TOKEN',
        message: 'Token claims missing required subject identity.'
      });
    }

    req.user = decoded;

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

function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }

  try {
    const token = authHeader.split(' ')[1];
    if (!token || token.length > 4096) return next();
    const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    if (decoded && (decoded.userId || decoded.email)) {
      req.user = decoded;
    }
  } catch (e) {

  }
  next();
}

module.exports = {
  auth,
  optionalAuth,
  JWT_SECRET
};
