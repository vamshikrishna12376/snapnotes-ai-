const multer = require('multer');
const ApiError = require('../utils/ApiError');
const { env } = require('../config/env');

/**
 * Central Express error handler.
 * Guarantees every error response uses { error: "readable message" }
 * and prevents stack traces or internal secrets from leaking to clients.
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';

  if (err instanceof multer.MulterError) {
    statusCode = 400;
    if (err.code === 'LIMIT_FILE_SIZE') {
      message = `File is too large. Maximum size is ${env.maxFileSizeMb} MB.`;
    } else if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      message = 'Upload field name must be "file"';
    } else {
      message = err.message;
    }
  } else if (err instanceof ApiError) {
    statusCode = err.statusCode;
    message = err.message;
  } else if (err.name === 'CastError') {
    statusCode = 400;
    message = 'Invalid ID format';
  } else if (err.name === 'ValidationError') {
    statusCode = 400;
    message = Object.values(err.errors)
      .map((item) => item.message)
      .join('; ');
  } else if (err.code === 11000) {
    statusCode = 409;
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    message = `A record with that ${field} already exists`;
  } else if (err.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Malformed JSON in request body';
  } else if (err.type === 'entity.too.large') {
    statusCode = 413;
    message = 'Request body exceeds the 1 MB limit';
  } else if (statusCode >= 500) {
    // Log internal errors on the server, return a safe generic message to clients.
    console.error(`[error] ${req.method} ${req.originalUrl} ->`, err.message);
    if (!env.isProd) {
      console.error(err.stack);
    }
    message = 'Something went wrong on the server';
  }

  return res.status(statusCode).json({ error: message });
}

module.exports = errorHandler;
