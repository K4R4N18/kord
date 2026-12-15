const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const config = require('../config/env');
const { sendPasswordResetEmail } = require('../utils/mailer');
const { signToken } = require('../middleware/auth');
const { generateId, generateSecureToken } = require('../utils/crypto');
const {
  sanitizeString,
  sanitizeAvatar,
  isValidEmail,
  isValidUsername,
  isStrongPassword,
} = require('../utils/sanitize');
const { getInitials, makeAvatar } = require('../utils/avatar');
const { applyProfileFields } = require('../utils/profile');
const asyncHandler = require('../utils/asyncHandler');

const AVATAR_COLORS = ['#6366f1', '#ec4899', '#10b981', '#f59e0b', '#0ea5e9', '#8b5cf6', '#14b8a6'];

exports.register = asyncHandler(async (req, res) => {
  const name = sanitizeString(req.body.name || req.body.username || '', 60);
  const username = sanitizeString(req.body.username || '', 28).toLowerCase();
  const email = sanitizeString(req.body.email || '', 120).toLowerCase();
  const password = req.body.password || '';

  if (!name || !isValidEmail(email) || !isValidUsername(username) || !isStrongPassword(password)) {
    return res.status(400).json({
      error:
        'Please provide a valid name, username (3-28 alphanumeric/._- chars), email, and password (6+ chars).',
    });
  }

  const existingEmail = await User.findOne({ email });
  if (existingEmail) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }
  const existingUsername = await User.findOne({ username });
  if (existingUsername) {
    return res.status(409).json({ error: 'This username is already taken.' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const totalUsers = await User.countDocuments();
  const color = AVATAR_COLORS[totalUsers % AVATAR_COLORS.length];

  const user = await User.create({
    name,
    username,
    email,
    passwordHash,
    avatar: makeAvatar(getInitials(name), color),
    title: 'Team Member',
    bio: '',
    status: 'online',
    customStatus: '',
    lastSeen: new Date(),
    profileCompleted: false,
    theme: 'dark',
    notificationsEnabled: true,
    e2eePublicKey: null,
    revokedSessions: [],
  });

  const sessionId = generateId('sess');
  const token = signToken(user, sessionId);

  res.status(201).json({
    token,
    user: user.toJSON(),
    requiresProfileSetup: true,
  });
});

exports.login = asyncHandler(async (req, res) => {
  const identifier = sanitizeString(req.body.email || req.body.identifier || '', 120).toLowerCase();
  const password = req.body.password || '';

  if (!identifier || !password) {
    return res.status(400).json({ error: 'Email/username and password are required.' });
  }

  const user = await User.findOne({
    $or: [{ email: identifier }, { username: identifier }],
  });
  if (!user) {
    return res.status(401).json({ error: 'Invalid credentials.' });
  }

  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) {
    return res.status(401).json({ error: 'Invalid credentials.' });
  }

  user.status = 'online';
  user.lastSeen = new Date();
  await user.save();

  const sessionId = generateId('sess');
  const token = signToken(user, sessionId);

  res.json({
    token,
    user: user.toJSON(),
    requiresProfileSetup: !user.profileCompleted,
  });
});

exports.me = asyncHandler(async (req, res) => {
  res.json({ user: req.user.toJSON() });
});

exports.setupProfile = asyncHandler(async (req, res) => {
  const applied = applyProfileFields(req.user, req.body);
  if (!applied.ok) return res.status(400).json({ error: applied.error });
  req.user.profileCompleted = true;
  await req.user.save();

  res.json({ user: req.user.toJSON() });
});

exports.changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !isStrongPassword(newPassword)) {
    return res.status(400).json({ error: 'Provide current password and a new password (6+ chars).' });
  }

  const valid = await bcrypt.compare(currentPassword, req.user.passwordHash);
  if (!valid) {
    return res.status(401).json({ error: 'Current password is incorrect.' });
  }

  req.user.passwordHash = await bcrypt.hash(newPassword, 10);
  // Bump the token version so every older session must log in again, then issue a fresh one.
  req.user.tokenVersion = (req.user.tokenVersion || 0) + 1;
  req.user.revokedSessions = [];
  // A pending reset link must not work after a password change.
  req.user.passwordResetHash = '';
  req.user.passwordResetExpires = null;
  await req.user.save();

  const token = signToken(req.user, generateId('sess'));
  res.json({ message: 'Password updated successfully.', token });
});

function hashResetToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

exports.forgotPassword = asyncHandler(async (req, res) => {
  const email = sanitizeString(req.body.email || '', 120).toLowerCase();
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Enter a valid email address.' });
  }

  // The same reply is sent for a known and an unknown email, so the endpoint
  // cannot be used to check which addresses have an account.
  const reply = { message: 'If an account exists for that email, a reset link is on its way.' };
  const user = await User.findOne({ email });
  if (!user) {
    return res.json(reply);
  }

  const token = generateSecureToken(32);
  const ttlMinutes = config.passwordResetTtlMinutes;
  user.passwordResetHash = hashResetToken(token);
  user.passwordResetExpires = new Date(Date.now() + ttlMinutes * 60 * 1000);
  await user.save();

  const base = String(config.clientUrl || '').replace(/\/+$/, '');
  const resetUrl = `${base}/reset-password?token=${encodeURIComponent(token)}`;
  const mail = await sendPasswordResetEmail({
    to: user.email,
    name: user.name,
    resetUrl,
    ttlMinutes,
  });

  const body = { ...reply };
  if (!mail.sent) {
    console.warn(`[Password reset] Email not sent (${mail.reason}). Link for ${user.email}: ${resetUrl}`);
    // In development, hand the link back so the flow works without an email provider.
    if (config.nodeEnv !== 'production') {
      body.devResetUrl = resetUrl;
    }
  }

  res.json(body);
});

exports.resetPassword = asyncHandler(async (req, res) => {
  const token = typeof req.body.token === 'string' ? req.body.token.trim() : '';
  const newPassword = req.body.newPassword || '';
  const invalidLink = 'This reset link is invalid or has expired. Request a new one.';
  if (!token) {
    return res.status(400).json({ error: invalidLink });
  }
  if (!isStrongPassword(newPassword)) {
    return res.status(400).json({ error: 'Enter a new password with 6 or more characters.' });
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  // One atomic update: two requests with the same link cannot both succeed.
  const user = await User.findOneAndUpdate(
    {
      passwordResetHash: hashResetToken(token),
      passwordResetExpires: { $gt: new Date() },
    },
    {
      $set: {
        passwordHash,
        passwordResetHash: '',
        passwordResetExpires: null,
        revokedSessions: [],
      },
      // Every old session must sign in again with the new password.
      $inc: { tokenVersion: 1 },
    },
    { new: true }
  );
  if (!user) {
    return res.status(400).json({ error: invalidLink });
  }

  res.json({ message: 'Password updated. You can sign in with the new password.' });
});

exports.logout = asyncHandler(async (req, res) => {
  const revoked = Array.isArray(req.user.revokedSessions) ? [...req.user.revokedSessions] : [];
  if (req.sessionId && !revoked.includes(req.sessionId)) {
    revoked.push(req.sessionId);
  }
  req.user.status = 'offline';
  req.user.lastSeen = new Date();
  req.user.revokedSessions = revoked;
  await req.user.save();

  res.json({ message: 'Logged out successfully.' });
});
