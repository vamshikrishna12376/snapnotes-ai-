const { env } = require('../config/env');

/**
 * Structured JSON request logger.
 * Deliberately excludes headers, cookies, query strings containing tokens,
 * and request bodies so secrets/PII never enter log streams.
 */
function requestLogger(req, res, next) {
  // Keep Jest output clean during automated test runs.
  if (env.isTest) {
    return next();
  }

  const start = Date.now();
  res.on('finish', () => {
    const entry = {
      level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
      timestamp: new Date().toISOString(),
      method: req.method,
      // Use req.path (without query string) to avoid logging sensitive query params.
      path: req.path,
      status: res.statusCode,
      durationMs: Date.now() - start,
    };
    if (req.user?._id) {
      entry.userId = String(req.user._id);
    }
    console.log(JSON.stringify(entry));
  });

  return next();
}

module.exports = requestLogger;
