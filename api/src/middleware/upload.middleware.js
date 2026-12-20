const path = require('path');
const multer = require('multer');
const { env } = require('../config/env');
const ApiError = require('../utils/ApiError');

// Allowlist maps each accepted MIME type to its permitted file extensions.
// Checking BOTH mimetype and extension prevents simple spoofing like renaming .exe -> .png.
const ALLOWED_MIME_EXTENSIONS = {
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'application/pdf': ['.pdf'],
};

const MAX_FILE_SIZE_BYTES = env.maxFileSizeMb * 1024 * 1024;

// Keep files in memory so the controller can verify note ownership BEFORE
// writing bytes to disk (or uploading to Azure Blob Storage).
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter(_req, file, cb) {
    const allowedExts = ALLOWED_MIME_EXTENSIONS[file.mimetype];
    const ext = path.extname(file.originalname || '').toLowerCase();

    if (!allowedExts || !allowedExts.includes(ext)) {
      return cb(new ApiError(400, 'Only PNG, JPEG, and PDF files are allowed'));
    }
    return cb(null, true);
  },
});

module.exports = {
  uploadSingleFile: upload.single('file'),
  ALLOWED_MIME_EXTENSIONS,
  MAX_FILE_SIZE_BYTES,
};
