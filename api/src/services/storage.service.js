const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const {
  BlobServiceClient,
  StorageSharedKeyCredential,
  BlobSASPermissions,
  SASProtocol,
  generateBlobSASQueryParameters,
} = require('@azure/storage-blob');
const { env } = require('../config/env');
const ApiError = require('../utils/ApiError');

// Map MIME types to canonical extensions so stored names never depend on user input.
const MIME_TO_EXT = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'application/pdf': '.pdf',
};

const SAS_TTL_MS = 60 * 60 * 1000; // 1 hour read-only SAS token

function generateStoredName(mimeType) {
  const ext = MIME_TO_EXT[mimeType] || '';
  const random = crypto.randomBytes(16).toString('hex');
  return `${Date.now()}-${random}${ext}`;
}

/**
 * Extracts AccountName and AccountKey from an Azure Storage connection string
 * so we can sign 1-hour read-only SAS URLs for private blobs.
 */
function parseConnectionString(connStr) {
  const parts = {};
  for (const segment of String(connStr || '').split(';')) {
    const eqIndex = segment.indexOf('=');
    if (eqIndex > 0) {
      const key = segment.slice(0, eqIndex).trim();
      const value = segment.slice(eqIndex + 1).trim();
      parts[key] = value;
    }
  }
  return parts;
}

/**
 * Local disk storage backend (development & tests).
 * Serves files via Express static middleware at /uploads/<storedName>.
 */
const localStorage = {
  async save(file) {
    const uploadDir = process.env.UPLOAD_DIR
      ? path.resolve(__dirname, '../../', process.env.UPLOAD_DIR)
      : env.uploadDir;
    await fs.mkdir(uploadDir, { recursive: true });
    const storedName = generateStoredName(file.mimetype);
    const fullPath = path.join(uploadDir, storedName);

    // Extra guard against accidental path traversal.
    if (!fullPath.startsWith(uploadDir + path.sep)) {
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
    const uploadDir = process.env.UPLOAD_DIR
      ? path.resolve(__dirname, '../../', process.env.UPLOAD_DIR)
      : env.uploadDir;
    // Use basename to ensure only a filename inside uploadDir can ever be unlinked.
    const safeName = path.basename(storedName);
    const fullPath = path.join(uploadDir, safeName);
    try {
      await fs.unlink(fullPath);
    } catch (err) {
      if (err.code !== 'ENOENT') {
        console.warn(`[storage:local] Failed to remove ${safeName}: ${err.message}`);
      }
    }
  },

  async getReadUrl(storedName, fallbackUrl) {
    return fallbackUrl || `/uploads/${path.basename(storedName)}`;
  },
};

// Cached Azure client so we reuse HTTP connections across requests.
let cachedAzureState = null;

function getAzureClient() {
  const connStr = process.env.AZURE_STORAGE_CONNECTION_STRING || env.azureStorageConnectionString;
  const containerName = process.env.AZURE_STORAGE_CONTAINER || env.azureStorageContainer;

  if (!connStr || !containerName) {
    throw new ApiError(
      503,
      'AZURE_STORAGE_CONNECTION_STRING and AZURE_STORAGE_CONTAINER must be configured.'
    );
  }

  if (
    cachedAzureState &&
    cachedAzureState.connStr === connStr &&
    cachedAzureState.containerName === containerName
  ) {
    return cachedAzureState;
  }

  const parsed = parseConnectionString(connStr);
  if (!parsed.AccountName || !parsed.AccountKey) {
    throw new ApiError(
      500,
      'AZURE_STORAGE_CONNECTION_STRING is missing AccountName or AccountKey.'
    );
  }

  const blobServiceClient = BlobServiceClient.fromConnectionString(connStr);
  const containerClient = blobServiceClient.getContainerClient(containerName);
  const sharedKeyCredential = new StorageSharedKeyCredential(parsed.AccountName, parsed.AccountKey);

  cachedAzureState = {
    connStr,
    containerName,
    containerClient,
    sharedKeyCredential,
    ensured: false,
  };
  return cachedAzureState;
}

function buildSasReadUrl(containerClient, sharedKeyCredential, containerName, storedName) {
  const blobClient = containerClient.getBlockBlobClient(storedName);
  // Allow a small clock-skew buffer so newly issued SAS links work immediately.
  const startsOn = new Date(Date.now() - 2 * 60 * 1000);
  const expiresOn = new Date(Date.now() + SAS_TTL_MS);

  const sasToken = generateBlobSASQueryParameters(
    {
      containerName,
      blobName: storedName,
      permissions: BlobSASPermissions.parse('r'),
      protocol: SASProtocol.Https,
      startsOn,
      expiresOn,
    },
    sharedKeyCredential
  ).toString();

  return `${blobClient.url}?${sasToken}`;
}

/**
 * Azure Blob Storage backend (production).
 * Stores blobs in a PRIVATE container and serves 1-hour read-only SAS URLs.
 */
const azureStorage = {
  async save(file) {
    const state = getAzureClient();
    if (!state.ensured) {
      // Omit `access` option so the container remains strictly private.
      await state.containerClient.createIfNotExists();
      state.ensured = true;
    }

    const storedName = generateStoredName(file.mimetype);
    const blockBlobClient = state.containerClient.getBlockBlobClient(storedName);

    await blockBlobClient.uploadData(file.buffer, {
      blobHTTPHeaders: {
        blobContentType: file.mimetype,
      },
    });

    // Store the base URL (no SAS query string) in MongoDB; fresh SAS URLs are generated on read.
    return {
      storedName,
      url: blockBlobClient.url,
    };
  },

  async remove(storedName) {
    if (!storedName) return;
    const state = getAzureClient();
    const blockBlobClient = state.containerClient.getBlockBlobClient(storedName);
    await blockBlobClient.deleteIfExists();
  },

  async getReadUrl(storedName, fallbackUrl) {
    if (!storedName) return fallbackUrl || '';
    const state = getAzureClient();
    return buildSasReadUrl(
      state.containerClient,
      state.sharedKeyCredential,
      state.containerName,
      storedName
    );
  },
};

function getProvider() {
  const provider = (process.env.STORAGE_PROVIDER || env.storageProvider || 'local').toLowerCase();
  if (provider === 'local') {
    return localStorage;
  }
  if (provider === 'azure') {
    return azureStorage;
  }
  throw new ApiError(500, `Unsupported STORAGE_PROVIDER: ${provider}`);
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
  parseConnectionString,
};
