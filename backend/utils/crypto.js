const crypto = require('crypto');

/**
 * Generate a URL-safe cryptographically secure invitation token.
 */
function generateSecureToken(bytes = 24) {
  return crypto.randomBytes(bytes).toString('base64url');
}

/**
 * Generate a prefixed short ID for readable entity identification.
 */
function generateId(prefix = 'id') {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

module.exports = {
  generateSecureToken,
  generateId,
};
