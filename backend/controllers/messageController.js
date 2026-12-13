const Message = require('../models/Message');
const Notification = require('../models/Notification');
const User = require('../models/User');
const Group = require('../models/Group');
const Channel = require('../models/Channel');
const Team = require('../models/Team');
const Conversation = require('../models/Conversation');
const { isValidObjectId } = require('../models/schemaHelpers');
const {
  sanitizeMessageText,
  sanitizeString,
  sanitizeEmoji,
  escapeRegex,
  validateCiphertext,
} = require('../utils/sanitize');
const { canAccessTarget, canPostToTarget, hasTeamRole } = require('../services/permissions');
const { emitToRoom, emitToUser } = require('../services/realtime');
const asyncHandler = require('../utils/asyncHandler');
const { clampDurationMs, clampPeaks } = require('../utils/voice');

const MAX_ATTACHMENTS = 5;

function sanitizeAttachments(list) {
  if (!Array.isArray(list)) return [];
  return list
    .slice(0, MAX_ATTACHMENTS)
    .map((att) => {
      if (!att || typeof att !== 'object') return null;
      const url =
        typeof att.url === 'string' && att.url.startsWith('/uploads/') ? att.url.slice(0, 300) : '';
      if (!url) return null;

      const kind = att.kind === 'voice' ? 'voice' : 'file';
      const size = Number(att.size);
      const out = {
        filename: sanitizeString(att.filename || '', 200),
        originalName: sanitizeString(att.originalName || 'attachment', 200),
        mimeType: sanitizeString(att.mimeType || 'application/octet-stream', 120),
        size: Number.isFinite(size) ? Math.max(0, Math.round(size)) : 0,
        url,
        kind,
      };
      if (typeof att.id === 'string' && isValidObjectId(att.id)) out.id = att.id;
      if (typeof att.uploadedBy === 'string' && isValidObjectId(att.uploadedBy)) {
        out.uploadedBy = att.uploadedBy;
      }
      if (kind === 'voice') {
        out.durationMs = clampDurationMs(att.durationMs);
        out.peaks = clampPeaks(att.peaks);
      }
      return out;
    })
    .filter(Boolean);
}

async function hydrateMessages(messageDocs) {
  if (!messageDocs.length) return [];

  const senderIds = Array.from(new Set(messageDocs.map((m) => m.senderId.toString())));
  const replyIds = Array.from(
    new Set(messageDocs.map((m) => (m.replyToId ? m.replyToId.toString() : null)).filter(Boolean))
  );

  const [users, replyMsgs] = await Promise.all([
    User.find({ _id: { $in: senderIds } }),
    replyIds.length ? Message.find({ _id: { $in: replyIds } }) : Promise.resolve([]),
  ]);

  const replySenderIds = Array.from(
    new Set(replyMsgs.map((r) => r.senderId.toString()).filter((id) => !senderIds.includes(id)))
  );
  const extraUsers = replySenderIds.length ? await User.find({ _id: { $in: replySenderIds } }) : [];

  const userMap = new Map([...users, ...extraUsers].map((u) => [u.id, u.toJSON()]));
  const replyMap = new Map(replyMsgs.map((r) => [r.id, r.toJSON()]));

  return messageDocs.map((doc) => {
    const msg = doc.toJSON();
    const reply = msg.replyToId ? replyMap.get(msg.replyToId) : null;
    const replySender = reply ? userMap.get(reply.senderId) : null;
    return {
      ...msg,
      sender: userMap.get(msg.senderId) || null,
      replyTo: reply
        ? {
            id: reply.id,
            content: reply.deleted ? 'Message deleted' : reply.content,
            senderName: replySender ? replySender.name : 'Unknown',
          }
        : null,
    };
  });
}

async function hydrateMessage(doc) {
  const [hydrated] = await hydrateMessages([doc]);
  return hydrated;
}

const DEFAULT_MESSAGE_LIMIT = 300;
const MAX_MESSAGE_LIMIT = 500;

exports.getMessages = asyncHandler(async (req, res) => {
  const { targetType, targetId } = req.params;
  const q = sanitizeString(req.query.q || '', 120);

  const access = await canAccessTarget(req.user.id, targetType, targetId);
  if (!access.ok) return res.status(access.status).json({ error: access.error });

  const query = { targetType, targetId };
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    query.deleted = false;
    query.$or = [{ content: rx }, { 'attachments.originalName': rx }];
  }

  // A thread returns its newest page, not the whole history.
  const before = req.query.before ? new Date(req.query.before) : null;
  if (before && Number.isFinite(before.getTime())) {
    query.createdAt = { $lt: before };
  }
  const parsedLimit = Number.parseInt(req.query.limit, 10);
  const limit = Math.min(
    Math.max(Number.isFinite(parsedLimit) ? parsedLimit : DEFAULT_MESSAGE_LIMIT, 1),
    MAX_MESSAGE_LIMIT
  );

  const page = await Message.find(query).sort({ createdAt: -1 }).limit(limit);
  const list = page.reverse();
  const messages = await hydrateMessages(list);
  res.json({ messages });
});

exports.sendMessage = asyncHandler(async (req, res) => {
  const { targetType, targetId } = req.params;
  const access = await canPostToTarget(req.user.id, targetType, targetId);
  if (!access.ok) return res.status(access.status).json({ error: access.error });

  const content = sanitizeMessageText(req.body.content || '', 5000);
  const attachments = sanitizeAttachments(req.body.attachments);
  const replyToId = req.body.replyToId && isValidObjectId(req.body.replyToId) ? req.body.replyToId : null;
  // The envelope is client-built, so its shape and size are checked before it is stored.
  const cipherCheck = validateCiphertext(req.body.ciphertext ?? null);
  if (!cipherCheck.ok) return res.status(400).json({ error: cipherCheck.error });
  const ciphertext = cipherCheck.value;
  const encrypted = Boolean(req.body.encrypted) || Boolean(ciphertext);
  if (encrypted && !ciphertext) {
    return res.status(400).json({ error: 'Encrypted messages need a ciphertext envelope.' });
  }

  if (!content && attachments.length === 0 && !ciphertext) {
    return res.status(400).json({ error: 'Message content or attachment is required.' });
  }

  const msg = await Message.create({
    targetType,
    targetId,
    senderId: req.user._id,
    content,
    attachments,
    replyToId,
    reactions: [],
    readBy: [req.user._id],
    deliveredTo: [req.user._id],
    editedAt: null,
    deleted: false,
    encrypted,
    ciphertext,
  });

  const notificationBody = encrypted ? '🔒 Encrypted message' : content || 'Sent an attachment';

  if (targetType === 'dm') {
    const conv = access.entity;
    const recipients = await User.find({ _id: { $in: conv.participants } }).select(
      '_id notificationsEnabled'
    );
    const notifyEnabled = new Map(recipients.map((u) => [u.id, u.notificationsEnabled !== false]));

    const unreadDeltas = {};
    for (const pid of conv.participants) {
      const uid = pid.toString();
      if (uid === req.user.id) continue;
      // Atomic counter: two senders must not overwrite each other's unread count.
      unreadDeltas[`unreadCounts.${uid}`] = 1;
      if (!notifyEnabled.get(uid)) continue;
      const notif = await Notification.create({
        userId: uid,
        type: 'message',
        title: `New message from ${req.user.name}`,
        body: notificationBody,
        link: `/app/dm/${conv.id}`,
        actorId: req.user._id,
        read: false,
      });
      emitToUser(uid, 'notification:new', { notification: notif.toJSON() });
    }
    await Conversation.updateOne(
      { _id: conv._id },
      { $inc: unreadDeltas, $set: { updatedAt: new Date() } }
    );
  } else if (targetType === 'group') {
    const grp = access.entity;
    const memberUsers = await User.find({ _id: { $in: grp.members } }).select(
      '_id username notificationsEnabled'
    );
    const userById = new Map(memberUsers.map((u) => [u.id, u]));

    const unreadDeltas = {};
    for (const mid of grp.members) {
      const uid = mid.toString();
      if (uid !== req.user.id) {
        unreadDeltas[`unreadCounts.${uid}`] = 1;
        const isMuted = grp.mutedBy.some((m) => m.toString() === uid);
        const userObj = userById.get(uid);
        if (!isMuted && userObj && userObj.notificationsEnabled !== false) {
          const mentioned =
            userObj && content.toLowerCase().includes(`@${userObj.username.toLowerCase()}`);
          const notif = await Notification.create({
            userId: uid,
            type: mentioned ? 'mention' : 'group',
            title: mentioned
              ? `${req.user.name} mentioned you in ${grp.name}`
              : `New message in ${grp.name}`,
            body: `${req.user.name}: ${notificationBody}`,
            link: `/app/groups/${grp.id}`,
            actorId: req.user._id,
            read: false,
          });
          emitToUser(uid, 'notification:new', { notification: notif.toJSON() });
        }
      }
    }
    await Group.updateOne(
      { _id: grp._id },
      { $inc: unreadDeltas, $set: { updatedAt: new Date() } }
    );
  } else if (targetType === 'channel') {
    const { entity: channel, team } = access;
    const memberIds = team.members.map((m) => m.userId);
    const memberUsers = await User.find({ _id: { $in: memberIds } }).select(
      '_id username notificationsEnabled'
    );

    for (const userObj of memberUsers) {
      if (userObj.id !== req.user.id && userObj.notificationsEnabled !== false) {
        const mentioned = content.toLowerCase().includes(`@${userObj.username.toLowerCase()}`);
        if (mentioned || channel.name === 'announcements') {
          const notif = await Notification.create({
            userId: userObj._id,
            type: channel.name === 'announcements' ? 'announcement' : 'mention',
            title:
              channel.name === 'announcements'
                ? `Announcement in ${team.name}`
                : `${req.user.name} mentioned you in #${channel.name}`,
            body: notificationBody,
            link: `/app/teams/${team.id}/channels/${channel.id}`,
            actorId: req.user._id,
            read: false,
          });
          emitToUser(userObj.id, 'notification:new', { notification: notif.toJSON() });
        }
      }
    }
  }

  const hydrated = await hydrateMessage(msg);
  // One delivery path per message: channel rooms for channels, user rooms for DM/group.
  // Emitting to both used to deliver every message twice.
  if (targetType === 'channel') {
    emitToRoom(`channel:${targetId}`, 'message:receive', { message: hydrated });
  } else if (targetType === 'dm') {
    access.entity.participants.forEach((uid) => {
      emitToUser(uid.toString(), 'message:receive', { message: hydrated });
    });
  } else if (targetType === 'group') {
    access.entity.members.forEach((uid) => {
      emitToUser(uid.toString(), 'message:receive', { message: hydrated });
    });
  }

  res.status(201).json({ message: hydrated });
});

exports.editMessage = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Message not found.' });
  }
  const msg = await Message.findById(req.params.id);
  if (!msg) return res.status(404).json({ error: 'Message not found.' });
  if (msg.deleted) return res.status(400).json({ error: 'This message was deleted.' });
  if (msg.senderId.toString() !== req.user.id) {
    return res.status(403).json({ error: 'You can only edit your own messages.' });
  }

  const access = await canPostToTarget(req.user.id, msg.targetType, msg.targetId.toString());
  if (!access.ok) return res.status(access.status).json({ error: access.error });

  const content = sanitizeMessageText(req.body.content || '', 5000);
  if (!content) return res.status(400).json({ error: 'Message content cannot be empty.' });

  msg.content = content;
  msg.editedAt = new Date();
  await msg.save();

  const hydrated = await hydrateMessage(msg);
  emitToRoom(`${msg.targetType}:${msg.targetId.toString()}`, 'message:updated', {
    message: hydrated,
  });
  res.json({ message: hydrated });
});

exports.deleteMessage = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Message not found.' });
  }
  const msg = await Message.findById(req.params.id);
  if (!msg) return res.status(404).json({ error: 'Message not found.' });
  if (msg.deleted) return res.status(400).json({ error: 'This message was already deleted.' });

  const targetId = msg.targetId.toString();
  let canModerate = msg.senderId.toString() === req.user.id;
  if (canModerate) {
    // A removed or restricted user must not be able to delete old messages.
    const access = await canAccessTarget(req.user.id, msg.targetType, targetId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });
  }
  if (!canModerate && msg.targetType === 'channel') {
    const channel = await Channel.findById(msg.targetId);
    const team = channel ? await Team.findById(channel.teamId) : null;
    if (team && hasTeamRole(team, req.user.id, 'Moderator')) canModerate = true;
  } else if (!canModerate && msg.targetType === 'group') {
    const grp = await Group.findById(msg.targetId);
    if (grp && grp.admins.some((a) => a.toString() === req.user.id)) canModerate = true;
  }

  if (!canModerate) {
    return res.status(403).json({ error: 'Not authorized to delete this message.' });
  }

  msg.deleted = true;
  msg.content = 'This message was deleted.';
  msg.attachments = [];
  // Drop the secret so a deleted encrypted message cannot be rendered from cache.
  msg.encrypted = false;
  msg.ciphertext = null;
  msg.editedAt = new Date();
  await msg.save();

  const hydrated = await hydrateMessage(msg);
  emitToRoom(`${msg.targetType}:${msg.targetId.toString()}`, 'message:updated', {
    message: hydrated,
  });
  res.json({ message: hydrated });
});

exports.toggleReaction = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Message not found.' });
  }
  const msg = await Message.findById(req.params.id);
  if (!msg) return res.status(404).json({ error: 'Message not found.' });
  if (msg.deleted) return res.status(400).json({ error: 'This message was deleted.' });
  const access = await canAccessTarget(req.user.id, msg.targetType, msg.targetId.toString());
  if (!access.ok) return res.status(access.status).json({ error: access.error });

  const emoji = sanitizeEmoji(req.body.emoji || '', 16);
  if (!emoji) return res.status(400).json({ error: 'Emoji is required.' });

  // Single-document atomic updates: two people reacting at once must both land.
  const removed = await Message.updateOne(
    { _id: msg._id, reactions: { $elemMatch: { emoji, userIds: req.user._id } } },
    { $pull: { 'reactions.$.userIds': req.user._id } }
  );
  if (!removed.modifiedCount) {
    const added = await Message.updateOne(
      { _id: msg._id, 'reactions.emoji': emoji },
      { $addToSet: { 'reactions.$.userIds': req.user._id } }
    );
    if (!added.matchedCount) {
      await Message.updateOne(
        { _id: msg._id, 'reactions.emoji': { $ne: emoji } },
        { $push: { reactions: { emoji, userIds: [req.user._id] } } }
      );
    }
  }
  // A reaction with no users left is noise in the UI.
  await Message.updateOne({ _id: msg._id }, { $pull: { reactions: { userIds: { $size: 0 } } } });

  const fresh = await Message.findById(msg._id);
  const hydrated = await hydrateMessage(fresh || msg);
  emitToRoom(`${msg.targetType}:${msg.targetId.toString()}`, 'message:updated', {
    message: hydrated,
  });
  res.json({ message: hydrated });
});

exports.togglePin = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Message not found.' });
  }
  const msg = await Message.findById(req.params.id);
  if (!msg) return res.status(404).json({ error: 'Message not found.' });
  if (msg.deleted) return res.status(400).json({ error: 'Deleted messages cannot be pinned.' });
  const access = await canAccessTarget(req.user.id, msg.targetType, msg.targetId.toString());
  if (!access.ok) return res.status(access.status).json({ error: access.error });

  const entity = access.entity;
  const modelByType = { dm: Conversation, group: Group, channel: Channel };
  const TargetModel = modelByType[msg.targetType];

  // Atomic pull/push: pinning while someone else pins must not clobber the list.
  const unpinned = await TargetModel.updateOne(
    { _id: entity._id, pinnedMessageIds: msg._id },
    { $pull: { pinnedMessageIds: msg._id } }
  );
  const isPinned = unpinned.modifiedCount > 0;
  if (!isPinned) {
    await TargetModel.updateOne(
      { _id: entity._id, pinnedMessageIds: { $ne: msg._id } },
      { $addToSet: { pinnedMessageIds: msg._id } }
    );
  }

  const refreshed = await TargetModel.findById(entity._id).select('pinnedMessageIds');
  const pinnedIds = (refreshed?.pinnedMessageIds || []).map((id) => id.toString());
  emitToRoom(`${msg.targetType}:${msg.targetId.toString()}`, 'target:pinnedUpdated', {
    targetType: msg.targetType,
    targetId: msg.targetId.toString(),
    pinnedMessageIds: pinnedIds,
  });

  res.json({ pinnedMessageIds: pinnedIds, pinned: !isPinned });
});

exports.hydrateMessage = hydrateMessage;
