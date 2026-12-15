const multer = require('multer');
const path = require('path');
const fs = require('fs');
const os = require('os');
const config = require('../config/env');
const { generateId } = require('../utils/crypto');

// With S3 the local folder is only a short-lived staging area.
const stagingDir =
  config.storageProvider === 's3'
    ? path.join(os.tmpdir(), 'kord-upload-staging')
    : config.uploadDir;

if (!fs.existsSync(stagingDir)) {
  fs.mkdirSync(stagingDir, { recursive: true });
}

const ALLOWED_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp',
  '.mp3', '.wav', '.ogg', '.m4a', '.webm',
  '.mp4', '.mov', '.m4v',
  '.pdf', '.doc', '.docx', '.txt', '.md', '.csv', '.json', '.zip',
]);

const ALLOWED_MIME_PREFIXES = ['image/', 'audio/', 'video/'];
const ALLOWED_EXACT_MIMES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'application/zip',
  'application/x-zip-compressed',
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, stagingDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = `${generateId('file')}${ext}`;
    cb(null, safeName);
  },
});

function fileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();

  const extAllowed = ALLOWED_EXTENSIONS.has(ext);
  const mimeAllowed =
    ALLOWED_EXACT_MIMES.has(mime) ||
    ALLOWED_MIME_PREFIXES.some((prefix) => mime.startsWith(prefix));

  if (!extAllowed || !mimeAllowed || mime === 'image/svg+xml') {
    return cb(
      new multer.MulterError(
        'LIMIT_UNEXPECTED_FILE',
        `Unsupported file type (${ext || mime}). Allowed: raster images, audio, video, PDF, Word docs, text, CSV, JSON, ZIP.`
      )
    );
  }
  cb(null, true);
}

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: config.maxFileSizeBytes,
    files: 5,
  },
});

module.exports = {
  upload,
};
