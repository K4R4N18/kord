const Notification = require('../models/Notification');
const User = require('../models/User');
const { isValidObjectId } = require('../models/schemaHelpers');
const asyncHandler = require('../utils/asyncHandler');

exports.listNotifications = asyncHandler(async (req, res) => {
  const docs = await Notification.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(100);
  const actorIds = Array.from(
    new Set(docs.map((n) => (n.actorId ? n.actorId.toString() : null)).filter(Boolean))
  );
  const actors = actorIds.length ? await User.find({ _id: { $in: actorIds } }) : [];
  const actorMap = new Map(actors.map((a) => [a.id, a.toJSON()]));

  const notifications = docs.map((doc) => {
    const n = doc.toJSON();
    return {
      ...n,
      actor: n.actorId ? actorMap.get(n.actorId) || null : null,
    };
  });
  const unreadCount = notifications.filter((n) => !n.read).length;
  res.json({ notifications, unreadCount });
});

exports.markRead = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Notification not found.' });
  }
  const notif = await Notification.findOneAndUpdate(
    { _id: req.params.id, userId: req.user._id },
    { read: true },
    { new: true }
  );
  if (!notif) return res.status(404).json({ error: 'Notification not found.' });
  res.json({ notification: notif.toJSON() });
});

exports.markAllRead = asyncHandler(async (req, res) => {
  await Notification.updateMany({ userId: req.user._id, read: false }, { read: true });
  res.json({ unreadCount: 0 });
});
