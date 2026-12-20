const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const { env } = require('../config/env');
const ApiError = require('../utils/ApiError');

// Map MIME types to canonical extensions so stored names never depend on user input.
const MIME_TO_EXT = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'application/pdf': '.pdf',
};

function generateStoredName(mimeType) {
  const ext = MIME_TO_EXT[mimeType] || '';
  const random = crypto.randomBytes(16).toString('hex');
  return `${Date.now()}-${random}${ext}`;
}

/**
 * Local disk storage backend (development & tests).
 * Serves files via Express static middleware at /uploads/<storedName>.
 */
const localStorage = {
  async save(file) {
    await fs.mkdir(env.uploadDir, { recursive: true });
    const storedName = generateStoredName(file.mimetype);
    const fullPath = path.join(env.uploadDir, storedName);

    // Extra guard against accidental path traversal.
    if (!fullPath.startsWith(env.uploadDir + path.sep)) {
      throw new ApiError(400, 'Invalid file path');
    }

    await fs.writeFile(fullPath, file.buffer);
    return {
      storedName,
      url: `/uploads/${storedName}`,
    };
  },

  async remove(storedName) {
    if (!storedName) return;
    // Use basename to ensure only a filename inside uploadDir can ever be unlinked.
    const safeName = path.basename(storedName);
    const fullPath = path.join(env.uploadDir, safeName);
    try {
      await fs.unlink(fullPath);
    } catch (err) {
      // Missing files shouldn't crash note/attachment deletion.
      if (err.code !== 'ENOENT') {
        console.warn(`[storage:local] Failed to remove ${safeName}: ${err.message}`);
      }
    }
  },

  async getReadUrl(storedName, fallbackUrl) {
    return fallbackUrl || `/uploads/${path.basename(storedName)}`;
  },
};

function getProvider() {
  if (env.storageProvider === 'local') {
    return localStorage;
  }
  if (env.storageProvider === 'azure') {
    throw new ApiError(501, 'Azure Blob Storage provider is configured in Phase 4');
  }
  throw new ApiError(500, `Unsupported STORAGE_PROVIDER: ${env.storageProvider}`);
}

/**
 * Public storage interface used by controllers.
 * Controllers never care whether files live on local disk or Azure Blob Storage.
 */
async function save(file) {
  return getProvider().save(file);
}

async function remove(storedName) {
  return getProvider().remove(storedName);
}

async function getReadUrl(storedName, fallbackUrl) {
  return getProvider().getReadUrl(storedName, fallbackUrl);
}

module.exports = {
  save,
  remove,
  getReadUrl,
  generateStoredName,
};
