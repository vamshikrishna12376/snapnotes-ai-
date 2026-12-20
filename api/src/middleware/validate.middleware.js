const ApiError = require('../utils/ApiError');

/**
 * Validates req[source] against a Zod schema and replaces it with the
 * parsed (trimmed/coerced/defaulted) value on success.
 */
function validate(schema, source = 'body') {
  return function validateMiddleware(req, _res, next) {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const message = result.error.issues
        .map((issue) => {
          const field = issue.path.join('.');
          return field ? `${field}: ${issue.message}` : issue.message;
        })
        .join('; ');
      return next(new ApiError(400, message || 'Invalid request input'));
    }

    req[source] = result.data;
    return next();
  };
}

module.exports = { validate };
