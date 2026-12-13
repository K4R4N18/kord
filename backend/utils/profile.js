const { sanitizeString, sanitizeAvatar } = require('./sanitize');

/**
 * Copy the shared profile text fields from a request body onto a user document.
 * Used by both registration profile setup and the settings screen.
 */
function applyProfileFields(user, body = {}) {
  if (body.name !== undefined) {
    const cleanName = sanitizeString(body.name, 60);
    if (!cleanName) return { ok: false, error: 'Name cannot be empty.' };
    user.name = cleanName;
  }
  if (body.title !== undefined) user.title = sanitizeString(body.title, 80);
  if (body.bio !== undefined) user.bio = sanitizeString(body.bio, 280);
  if (body.customStatus !== undefined) {
    user.customStatus = sanitizeString(body.customStatus, 80);
  }
  if (body.avatar !== undefined) {
    const avatar = sanitizeAvatar(body.avatar, user.avatar);
    if (avatar === null) {
      return {
        ok: false,
        error: 'Avatar must be an http(s) link or a PNG, JPEG, GIF or WebP data URL.',
      };
    }
    user.avatar = avatar;
  }
  return { ok: true };
}

module.exports = { applyProfileFields };
