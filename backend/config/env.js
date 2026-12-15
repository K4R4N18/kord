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
