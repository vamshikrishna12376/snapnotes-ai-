const { env, assertRequiredProdConfig } = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const app = require('./app');

async function startServer() {
  assertRequiredProdConfig();
  await connectDB(env.mongoUri);

  const server = app.listen(env.port, () => {
    console.log(`[api] SnapNotes API listening on http://localhost:${env.port} (${env.nodeEnv})`);
  });

  // Graceful shutdown so active requests finish cleanly on restarts/deploys.
  async function shutdown(signal) {
    console.log(`[api] Received ${signal}. Shutting down gracefully...`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

process.on('unhandledRejection', (reason) => {
  console.error('[api] Unhandled promise rejection:', reason);
  process.exit(1);
});

startServer().catch((err) => {
  console.error('[api] Failed to start server:', err.message);
  process.exit(1);
});
