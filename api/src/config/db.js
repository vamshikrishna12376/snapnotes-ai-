const mongoose = require('mongoose');

/**
 * Connect Mongoose to MongoDB (local) or Azure Cosmos DB for MongoDB.
 * Kept separate from app.js so Jest tests can connect to mongodb-memory-server.
 */
async function connectDB(uri) {
  if (!uri) {
    throw new Error('MONGO_URI is required to connect to the database');
  }

  // Azure Cosmos DB for MongoDB requires retryWrites=false.
  // Passing retryWrites: false automatically when connecting to Cosmos keeps
  // local MongoDB untouched while preventing write errors in production.
  const isCosmos = uri.includes('cosmos.azure.com');
  const options = {
    serverSelectionTimeoutMS: 10000,
    ...(isCosmos ? { retryWrites: false } : {}),
  };

  const connection = await mongoose.connect(uri, options);

  // Never log the full URI because it contains database credentials.
  const host = connection.connection.host || 'unknown-host';
  const dbName = connection.connection.name || 'default';
  console.log(
    `[db] Connected to ${isCosmos ? 'Cosmos DB (MongoDB API)' : 'MongoDB'} (${host}/${dbName})`
  );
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
