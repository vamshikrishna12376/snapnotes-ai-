/**
 * Wraps an async Express route handler so rejected promises are passed
 * to Express's error-handling middleware instead of causing unhandled rejections.
 */
function asyncHandler(fn) {
  return function wrappedHandler(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

module.exports = asyncHandler;
