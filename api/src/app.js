const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { env } = require('./config/env');
const { isDbConnected } = require('./config/db');
const authRoutes = require('./routes/auth.routes');
const notesRoutes = require('./routes/notes.routes');
const requestLogger = require('./middleware/requestLogger');
const errorHandler = require('./middleware/errorHandler');
const ApiError = require('./utils/ApiError');

const app = express();

// Trust the first proxy hop in production (Azure App Service) so rate limiting sees real client IPs.
if (env.isProd) {
  app.set('trust proxy', 1);
}

// Security headers. Allow cross-origin loading of uploaded images from the Next.js frontend.
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// Support one or more comma-separated allowed origins in CLIENT_ORIGIN.
const allowedOrigins = env.clientOrigin
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Allow server-to-server calls (no Origin header, e.g., curl or Next.js Server Components).
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new ApiError(403, 'Origin not allowed by CORS'));
    },
    credentials: true,
  })
);

// Cap JSON payload size at 1 MB to prevent oversized-body abuse.
app.use(express.json({ limit: '1mb' }));

// Structured JSON request logging (never logs secrets, tokens, or bodies).
app.use(requestLogger);

// Serve locally stored attachments in development (in prod, Azure Blob SAS URLs are returned).
if (env.storageProvider === 'local') {
  app.use(
    '/uploads',
    express.static(env.uploadDir, {
      // Prevent browsers from sniffing content types on user-uploaded files.
      setHeaders(res) {
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    })
  );
}

// Health check endpoint (checks live DB connection state for uptime & smoke checks).
app.get('/api/health', (_req, res) => {
  const dbConnected = isDbConnected();
  return res.status(dbConnected || env.isTest ? 200 : 503).json({
    data: {
      status: dbConnected ? 'ok' : 'degraded',
      database: dbConnected ? 'connected' : 'disconnected',
      storageProvider: env.storageProvider,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/notes', notesRoutes);

// Catch-all for unknown routes.
app.use((_req, _res, next) => {
  next(new ApiError(404, 'Route not found'));
});

// Central error handler must be registered last.
app.use(errorHandler);

module.exports = app;
