const path = require('path');
require('dotenv').config();

function parsePositiveInt(raw, fallback) {
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

const nodeEnv = process.env.NODE_ENV || 'development';
const jwtSecret = process.env.JWT_SECRET || (nodeEnv === 'production' ? '' : 'kord_dev_secret_key_change_before_production_2026');

if (nodeEnv === 'production' && !jwtSecret) {
  throw new Error('JWT_SECRET environment variable is required in production.');
}

const storageProvider = (process.env.STORAGE_PROVIDER || 'local').toLowerCase();
if (!['local', 's3'].includes(storageProvider)) {
  throw new Error('STORAGE_PROVIDER must be "local" or "s3".');
}

const s3Config = {
  bucket: process.env.S3_BUCKET || '',
  region: process.env.S3_REGION || 'auto',
  endpoint: process.env.S3_ENDPOINT || '',
  accessKeyId: process.env.S3_ACCESS_KEY_ID || '',
  secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '',
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
  prefix: (process.env.S3_KEY_PREFIX || 'uploads').replace(/^\/+|\/+$/g, ''),
};

if (storageProvider === 's3') {
  const missing = [
    ['S3_BUCKET', s3Config.bucket],
    ['S3_ACCESS_KEY_ID', s3Config.accessKeyId],
    ['S3_SECRET_ACCESS_KEY', s3Config.secretAccessKey],
  ]
    .filter(([, value]) => !value)
    .map(([name]) => name);
  if (missing.length) {
    throw new Error(`STORAGE_PROVIDER=s3 requires: ${missing.join(', ')}.`);
  }
}

const config = {
  port: parsePositiveInt(process.env.PORT, 5000),
  nodeEnv,
  // On a managed host (Render sets RENDER_EXTERNAL_URL) the API and the UI share
  // one public origin, so that URL is the allowed CORS/socket origin by default.
  clientUrl: process.env.CLIENT_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:5173',
  mongoUri: process.env.MONGO_URI || '',
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  maxFileSizeBytes: parsePositiveInt(process.env.MAX_FILE_SIZE_MB, 25) * 1024 * 1024,
  uploadDir: path.resolve(__dirname, '..', process.env.UPLOAD_DIR || 'uploads'),
  storageProvider,
  s3: s3Config,
  rateLimitWindowMs: parsePositiveInt(process.env.RATE_LIMIT_WINDOW_MS, 900000),
  rateLimitMaxRequests: parsePositiveInt(process.env.RATE_LIMIT_MAX_REQUESTS, 500),
  httpsEnabled: process.env.HTTPS_ENABLED === 'true',
  // Password reset email. Resend is used only when a key is set; without it
  // the link is printed to the server log (and returned in development).
  resendApiKey: process.env.RESEND_API_KEY || '',
  mailFrom: process.env.MAIL_FROM || 'Kord <onboarding@resend.dev>',
  passwordResetTtlMinutes: parsePositiveInt(process.env.PASSWORD_RESET_TTL_MINUTES, 60),
};

module.exports = config;
