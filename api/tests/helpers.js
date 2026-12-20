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

  // MongoDB does not publish arm64 debian12 tarballs on fastdl.mongodb.org.
  // Inside arm64 Linux containers (like local Jenkins on Apple Silicon), use the
  // compatible ubuntu-22.04 aarch64 build instead.
  const binaryOptions =
    process.platform === 'linux' && process.arch === 'arm64'
      ? {
          version: process.env.MONGOMS_VERSION || '7.0.14',
          os: { os: 'linux', dist: 'ubuntu', release: '22.04' },
        }
      : undefined;

  mongoServer = await MongoMemoryServer.create(
    binaryOptions ? { binary: binaryOptions } : undefined
  );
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
