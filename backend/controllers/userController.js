const User = require('../models/User');
const { isValidObjectId } = require('../models/schemaHelpers');
const {
  sanitizeString,
  isValidUsername,
  validateE2EEPublicKey,
  escapeRegex,
} = require('../utils/sanitize');
const { applyProfileFields } = require('../utils/profile');
const { emitToRoom } = require('../services/realtime');
const asyncHandler = require('../utils/asyncHandler');

exports.listUsers = asyncHandler(async (req, res) => {
  const q = sanitizeString(req.query.q || '', 80);
  const filter = q
    ? {
        $or: [
          { name: new RegExp(escapeRegex(q), 'i') },
          { username: new RegExp(escapeRegex(q), 'i') },
          { email: new RegExp(escapeRegex(q), 'i') },
          { title: new RegExp(escapeRegex(q), 'i') },
        ],
      }
    : {};

  const users = await User.find(filter).sort({ name: 1 }).limit(100);
  res.json({ users: users.map((u) => u.toJSON()) });
});

exports.getUserById = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'User not found.' });
  }
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found.' });
  res.json({ user: user.toJSON() });
});

exports.updateProfile = asyncHandler(async (req, res) => {
  const applied = applyProfileFields(req.user, req.body);
  if (!applied.ok) return res.status(400).json({ error: applied.error });
  if (req.body.username !== undefined) {
    const cleanUsername = sanitizeString(req.body.username, 28).toLowerCase();
    if (!isValidUsername(cleanUsername)) {
      return res.status(400).json({ error: 'Username must be 3-28 valid characters.' });
    }
    const existing = await User.findOne({
      username: cleanUsername,
      _id: { $ne: req.user._id },
    });
    if (existing) {
      return res.status(409).json({ error: 'Username already taken.' });
    }
    req.user.username = cleanUsername;
  }
  if (req.body.theme === 'dark' || req.body.theme === 'light') {
    req.user.theme = req.body.theme;
  }
  if (typeof req.body.notificationsEnabled === 'boolean') {
    req.user.notificationsEnabled = req.body.notificationsEnabled;
  }
  if (req.body.status === 'online' || req.body.status === 'away' || req.body.status === 'offline') {
    req.user.status = req.body.status;
    req.user.lastSeen = new Date();
  }
  if (req.body.e2eePublicKey !== undefined) {
    const key = validateE2EEPublicKey(req.body.e2eePublicKey);
    if (!key.ok) return res.status(400).json({ error: key.error });
    req.user.e2eePublicKey = key.value;
  }

  await req.user.save();
  const safeUser = req.user.toJSON();
  emitToRoom('global', 'user:updated', { user: safeUser });
  res.json({ user: safeUser });
});
