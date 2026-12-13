const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { signToken } = require('../middleware/auth');
const { generateId } = require('../utils/crypto');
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
  await req.user.save();

  const token = signToken(req.user, generateId('sess'));
  res.json({ message: 'Password updated successfully.', token });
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
