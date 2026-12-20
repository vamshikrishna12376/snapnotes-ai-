const mongoose = require('mongoose');

/**
 * Connect Mongoose to MongoDB (local) or Azure Cosmos DB for MongoDB.
 * Kept separate from app.js so Jest tests can connect to mongodb-memory-server.
 */
async function connectDB(uri) {
  if (!uri) {
    throw new Error('MONGO_URI is required to connect to the database');
  }

  // Cosmos DB for MongoDB does not support retryWrites=true on some API versions.
  // Respect whatever is in the connection string rather than forcing retryWrites.
  const connection = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
  });

  // Never log the full URI because it contains database credentials.
  const host = connection.connection.host || 'unknown-host';
  const dbName = connection.connection.name || 'default';
  console.log(`[db] Connected to MongoDB (${host}/${dbName})`);
  return connection;
}

async function disconnectDB() {
  await mongoose.disconnect();
}

function isDbConnected() {
  // readyState 1 === connected
  return mongoose.connection.readyState === 1;
}

module.exports = { connectDB, disconnectDB, isDbConnected };
