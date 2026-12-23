const rateLimit = require('express-rate-limit');

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: {
    success: false,
    error: 'TOO_MANY_REQUESTS',
    message: 'Too many requests from this IP address, please try again in a few minutes.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: {
    success: false,
    error: 'OTP_RATE_LIMITED',
    message: 'Too many OTP requests from this address. Please wait 15 minutes.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  message: {
    success: false,
    error: 'AI_RATE_LIMITED',
    message: 'AI rate limit reached. Please wait a moment before sending more queries.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

const paymentLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
  message: {
    success: false,
    error: 'CHECKOUT_RATE_LIMITED',
    message: 'Too many checkout attempts. Please wait 10 minutes.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

const authAttemptLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  skipSuccessfulRequests: true,
  message: {
    success: false,
    error: 'AUTH_RATE_LIMITED',
    message: 'Too many failed authentication attempts. Please wait 15 minutes.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

module.exports = {
  generalLimiter,
  otpLimiter,
  aiLimiter,
  paymentLimiter,
  authAttemptLimiter
};
