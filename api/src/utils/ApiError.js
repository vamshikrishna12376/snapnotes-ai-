/**
 * Custom error carrying an HTTP status code so controllers and services
 * can fail cleanly and let the central errorHandler format the JSON response.
 */
class ApiError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = ApiError;
