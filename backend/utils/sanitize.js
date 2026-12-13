/**
 * Input validation & sanitization helpers.
 */

function sanitizeString(value, maxLength = 4000) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/\0/g, '')
    .replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

/**
 * Plain text sanitization for chat messages (strips null bytes and control chars, bounds length).
 */
function sanitizeMessageText(value, maxLength = 5000) {
  return sanitizeString(value, maxLength);
}

function sanitizeEmoji(value, maxCodePoints = 16) {
  if (typeof value !== 'string') return '';
  const cleaned = value
    .replace(/\0/g, '')
    .replace(/[\u0001-\u001F\u007F]/g, '')
    .trim();
  return Array.from(cleaned).slice(0, maxCodePoints).join('');
}

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sanitizeAvatar(value, currentAvatar = '') {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (currentAvatar && trimmed === currentAvatar) return trimmed;
  if (trimmed.length > 200000) return null;

  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    return trimmed.slice(0, 2048);
  }
  if (/^data:image\/(png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  return null;
}

function validateE2EEPublicKey(key) {
  if (key === null) return { ok: true, value: null };
  if (!key || typeof key !== 'object' || Array.isArray(key)) {
    return { ok: false, error: 'Invalid E2EE public key format.' };
  }
  if (
    key.kty !== 'EC' ||
    key.crv !== 'P-256' ||
    typeof key.x !== 'string' ||
    typeof key.y !== 'string' ||
    key.x.length > 256 ||
    key.y.length > 256
  ) {
    return { ok: false, error: 'E2EE public key must be an ECDH P-256 JWK.' };
  }
  return {
    ok: true,
    value: {
      kty: 'EC',
      crv: 'P-256',
      x: key.x,
      y: key.y,
      ...(typeof key.ext === 'boolean' ? { ext: key.ext } : {}),
      ...(Array.isArray(key.key_ops) ? { key_ops: key.key_ops.filter((op) => typeof op === 'string').slice(0, 4) } : {}),
    },
  };
}

function validateCiphertext(ct) {
  if (ct === null || ct === undefined) return { ok: true, value: null };
  if (typeof ct !== 'object' || Array.isArray(ct)) {
    return { ok: false, error: 'Invalid encrypted payload.' };
  }
  if (
    typeof ct.alg !== 'string' ||
    typeof ct.iv !== 'string' ||
    typeof ct.data !== 'string' ||
    ct.alg.length > 64 ||
    ct.iv.length > 128 ||
    ct.data.length > 32768
  ) {
    return { ok: false, error: 'Invalid encrypted ciphertext envelope.' };
  }
  const out = { alg: ct.alg, iv: ct.iv, data: ct.data };
  if (ct.senderPublicJwk !== undefined) {
    const keyCheck = validateE2EEPublicKey(ct.senderPublicJwk);
    if (!keyCheck.ok) return { ok: false, error: 'Invalid senderPublicJwk in ciphertext.' };
    out.senderPublicJwk = keyCheck.value;
  }
  return { ok: true, value: out };
}

function isValidEmail(email) {
  if (typeof email !== 'string') return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

function isValidUsername(username) {
  if (typeof username !== 'string') return false;
  return /^[a-zA-Z0-9_.-]{3,28}$/.test(username.trim());
}

function isStrongPassword(password) {
  if (typeof password !== 'string') return false;
  return password.length >= 6 && password.length <= 128;
}

module.exports = {
  sanitizeString,
  sanitizeMessageText,
  sanitizeEmoji,
  escapeRegex,
  sanitizeAvatar,
  validateE2EEPublicKey,
  validateCiphertext,
  isValidEmail,
  isValidUsername,
  isStrongPassword,
};
