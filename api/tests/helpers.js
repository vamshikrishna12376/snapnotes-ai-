const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongoServer;
let tempUploadDir;

async function setupTestDb() {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test-jwt-secret-key-for-jest';
  process.env.STORAGE_PROVIDER = 'local';
  tempUploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'snapnotes-test-uploads-'));
  process.env.UPLOAD_DIR = tempUploadDir;

  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);

  // Ensure Mongoose indexes (including the text index on Note) are created before tests run.
  const Note = require('../src/models/Note');
  const User = require('../src/models/User');
  await Promise.all([Note.init(), User.init()]);
}

async function clearTestDb() {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
}

async function teardownTestDb() {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
  if (tempUploadDir) {
    await fs.rm(tempUploadDir, { recursive: true, force: true });
  }
}

module.exports = { setupTestDb, clearTestDb, teardownTestDb };
