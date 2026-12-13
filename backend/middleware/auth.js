const jwt = require('jsonwebtoken');
const config = require('../config/env');
const User = require('../models/User');
const { isValidObjectId } = require('../models/schemaHelpers');

function signToken(user, sessionId) {
  const userId = user.id || user._id?.toString();
  return jwt.sign(
    {
      sub: userId,
      email: user.email,
      username: user.username,
      sid: sessionId,
      tv: user.tokenVersion || 0,
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

async function verifyAuthToken(token) {
  if (!token) {
    return { ok: false, status: 401, error: 'Authentication required. Please log in.' };
  }

  let decoded;
  try {
    decoded = jwt.verify(token, config.jwtSecret);
  } catch {
    return { ok: false, status: 401, error: 'Invalid or expired authentication token.' };
  }

  if (!isValidObjectId(decoded.sub)) {
    return { ok: false, status: 401, error: 'Invalid authentication token.' };
  }

  const user = await User.findById(decoded.sub);
  if (!user) {
    return { ok: false, status: 401, error: 'Account no longer exists.' };
  }

  if ((decoded.tv || 0) !== (user.tokenVersion || 0)) {
    return { ok: false, status: 401, error: 'Session expired due to password change. Please log in again.' };
  }

  if (decoded.sid && Array.isArray(user.revokedSessions) && user.revokedSessions.includes(decoded.sid)) {
    return { ok: false, status: 401, error: 'Session has been revoked. Please log in again.' };
  }

  return { ok: true, user, sessionId: decoded.sid || null };
}

async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';

  try {
    const auth = await verifyAuthToken(token);
    if (!auth.ok) {
      return res.status(auth.status).json({ error: auth.error });
    }
    req.user = auth.user;
    req.sessionId = auth.sessionId;
    next();
  } catch (err) {
    next(err);
  }
}

async function authenticateSocket(socket, next) {
  const token =
    socket.handshake.auth?.token ||
    (socket.handshake.headers?.authorization || '').replace(/^Bearer\s+/i, '');

  try {
    const auth = await verifyAuthToken(token);
    if (!auth.ok) {
      return next(new Error(`Unauthorized: ${auth.error}`));
    }
    socket.user = auth.user;
    socket.sessionId = auth.sessionId;
    next();
  } catch {
    next(new Error('Unauthorized: authentication failed'));
  }
}

module.exports = {
  signToken,
  requireAuth,
  authenticateSocket,
};
