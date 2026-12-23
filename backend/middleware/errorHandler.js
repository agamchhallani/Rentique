const logger = require('../utils/logger');

function errorHandler(err, req, res, next) {
  logger.error(`[Unhandled Error] ${req.method} ${req.originalUrl}:`, err.stack || err.message);

  let statusCode = err.statusCode || (res.statusCode >= 400 ? res.statusCode : 500);
  let errorCode = err.code || 'SERVER_ERROR';
  let message = err.message || 'An unexpected internal error occurred.';

  if (err.name === 'CastError') {
    statusCode = 400;
    errorCode = 'INVALID_ID';
    message = 'Invalid resource identifier format.';
  } else if (err.name === 'ValidationError') {
    statusCode = 400;
    errorCode = 'VALIDATION_ERROR';
    message = 'Submitted data failed validation checks.';
  } else if (err.code === 11000) {
    statusCode = 409;
    errorCode = 'DUPLICATE_RECORD';
    message = 'A record with this unique identifier already exists.';
  } else if (
    err.name === 'MongoNetworkError' ||
    err.name === 'MongoServerSelectionError' ||
    err.name === 'MongooseServerSelectionError'
  ) {
    statusCode = 503;
    errorCode = 'DATABASE_UNAVAILABLE';
    message = 'Database service temporarily unavailable.';
  }

  const isProdServerErr = process.env.NODE_ENV === 'production' && statusCode >= 500;

  res.status(statusCode).json({
    success: false,
    error: errorCode,
    message: isProdServerErr ? 'An unexpected internal error occurred.' : message,
    ...(process.env.NODE_ENV === 'development' && statusCode >= 500 && { stack: err.stack })
  });
}

function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: 'NOT_FOUND',
    message: `Resource not found at ${req.method} ${req.originalUrl}`
  });
}

module.exports = {
  errorHandler,
  notFoundHandler
};
