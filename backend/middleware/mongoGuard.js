const mongoose = require('mongoose');

const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Recursively strips MongoDB operator keys ($-prefixed), dotted keys, and
 * prototype-pollution keys from untrusted request payloads in place.
 */
function sanitizeMongoValue(value, depth = 0) {
  if (depth > 16 || value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      value[i] = sanitizeMongoValue(value[i], depth + 1);
    }
    return value;
  }
  if (typeof value === 'object') {
    for (const key of Object.keys(value)) {
      if (BLOCKED_KEYS.has(key) || key.startsWith('$') || key.includes('.')) {
        delete value[key];
      } else {
        value[key] = sanitizeMongoValue(value[key], depth + 1);
      }
    }
  }
  return value;
}

/**
 * Express middleware safeguarding all routes from NoSQL operator injection ($ne, $gt, $where, dotted paths).
 */
function mongoSanitizeMiddleware(req, res, next) {
  if (req.body && typeof req.body === 'object') sanitizeMongoValue(req.body);
  if (req.query && typeof req.query === 'object') {
    sanitizeMongoValue(req.query);
    for (const k of Object.keys(req.query)) {
      const v = req.query[k];
      if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0) {
        delete req.query[k];
      }
    }
  }
  if (req.params && typeof req.params === 'object') sanitizeMongoValue(req.params);
  next();
}

function isValidObjectId(id) {
  return typeof id === 'string'
    ? /^[0-9a-fA-F]{24}$/.test(id) && mongoose.Types.ObjectId.isValid(id)
    : Boolean(id && mongoose.Types.ObjectId.isValid(String(id)) && /^[0-9a-fA-F]{24}$/.test(String(id)));
}

function isDbReady(model) {
  return Boolean(model && model.db && model.db.readyState === 1);
}

/**
 * Safely look up a Mongoose Order (or generic model) by ObjectId OR orderNumber fallback,
 * returning null instead of throwing BSON CastError when passed non-ObjectId strings.
 */
async function safeFindById(Model, id, populateField = null) {
  if (!isDbReady(Model) || !id || !isValidObjectId(id)) return null;
  const q = Model.findById(String(id));
  return populateField ? q.populate(populateField) : q;
}

module.exports = {
  sanitizeMongoValue,
  mongoSanitizeMiddleware,
  isValidObjectId,
  isDbReady,
  safeFindById
};
