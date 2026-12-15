const Commitment = require('../models/Commitment');
const User = require('../models/User');
const Notification = require('../models/Notification');
const Channel = require('../models/Channel');
const { emitToUser } = require('./realtime');

const TARGET_TYPES = ['dm', 'group', 'channel'];
const STATUSES = ['open', 'done', 'cancelled'];
const PROFILE_FIELDS = '_id name username avatar';

function minimalProfile(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    avatar: user.avatar || '',
  };
}

// Attach the people the UI needs for a commitment card. Only safe profile fields go out.
async function hydrateCommitments(docs) {
  if (!docs || !docs.length) return [];
  const plain = docs.map((doc) => (typeof doc.toJSON === 'function' ? doc.toJSON() : doc));
  const userIds = new Set();
  plain.forEach((c) => {
    [c.assigneeId, c.createdBy, c.completedBy].forEach((id) => {
      if (id) userIds.add(id.toString());
    });
  });

  const users = userIds.size
    ? await User.find({ _id: { $in: Array.from(userIds) } }).select(PROFILE_FIELDS)
    : [];
  const userMap = new Map(users.map((u) => [u.id, minimalProfile(u)]));

  return plain.map((c) => ({
    ...c,
    assignee: userMap.get(c.assigneeId) || null,
    creator: userMap.get(c.createdBy) || null,
    completedByUser: c.completedBy ? userMap.get(c.completedBy) || null : null,
  }));
}

async function hydrateCommitment(doc) {
  const [hydrated] = await hydrateCommitments([doc]);
  return hydrated;
}

function formatDueForNotification(dueAt) {
  const date = dueAt instanceof Date ? dueAt : new Date(dueAt);
  return date.toLocaleString('en-US', {
    timeZone: 'UTC',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

// The notification link opens the chat and asks ChatView to jump to the source message.
async function buildCommitmentLink(commitment) {
  const targetType = commitment.targetType;
  const targetId = commitment.targetId?.toString?.() || commitment.targetId;
  const messageId = commitment.messageId?.toString?.() || commitment.messageId;

  if (targetType === 'dm') return `/app/dm/${targetId}?message=${messageId}`;
  if (targetType === 'group') return `/app/groups/${targetId}?message=${messageId}`;
  if (targetType === 'channel') {
    const channel = await Channel.findById(targetId).select('teamId');
    if (!channel) return `/app?message=${messageId}`;
    return `/app/teams/${channel.teamId.toString()}/channels/${targetId}?message=${messageId}`;
  }
  return '/app';
}

// Create one persisted notification and push it to the user's open sockets.
async function createCommitmentNotification({ userId, title, body, link, actorId }) {
  const targetUser = await User.findById(userId).select('_id notificationsEnabled');
  if (!targetUser || targetUser.notificationsEnabled === false) return null;

  const notif = await Notification.create({
    userId: targetUser._id,
    type: 'commitment',
    title,
    body,
    link,
    actorId,
    read: false,
  });
  emitToUser(targetUser.id, 'notification:new', { notification: notif.toJSON() });
  return notif;
}

module.exports = {
  TARGET_TYPES,
  STATUSES,
  hydrateCommitments,
  hydrateCommitment,
  formatDueForNotification,
  buildCommitmentLink,
  createCommitmentNotification,
};
