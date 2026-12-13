const Group = require('../models/Group');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { isValidObjectId } = require('../models/schemaHelpers');
const { sanitizeString, sanitizeAvatar } = require('../utils/sanitize');
const { getInitials, makeAvatar } = require('../utils/avatar');
const {
  emitToUser,
  emitToRoom,
  joinUserToRoom,
  leaveUserFromRoom,
} = require('../services/realtime');
const asyncHandler = require('../utils/asyncHandler');

// Group broadcasts must not carry one viewer's unread count or mute flag.
function stripUserFields(group) {
  if (!group) return group;
  const { unreadCount, isMuted, ...shared } = group;
  return shared;
}

// One member lookup and one last-message query for the whole list, not per group.
async function hydrateGroups(groupDocs, currentUserId) {
  if (!groupDocs.length) return [];
  const uid = currentUserId.toString();
  const memberIds = new Set();
  groupDocs.forEach((groupDoc) => {
    (groupDoc.members || []).forEach((id) => memberIds.add(id.toString()));
  });

  const [memberDocs, lastRows] = await Promise.all([
    memberIds.size ? User.find({ _id: { $in: Array.from(memberIds) } }) : Promise.resolve([]),
    Message.aggregate([
      { $match: { targetType: 'group', targetId: { $in: groupDocs.map((g) => g._id) } } },
      { $sort: { createdAt: -1 } },
      { $group: { _id: '$targetId', doc: { $first: '$$ROOT' } } },
    ]),
  ]);

  const memberMap = new Map(memberDocs.map((member) => [member.id, member.toJSON()]));
  const lastMap = new Map(
    lastRows.map((row) => [row._id.toString(), Message.hydrate(row.doc).toJSON()])
  );

  return groupDocs.map((groupDoc) => {
    const group = groupDoc.toJSON();
    return {
      ...group,
      memberProfiles: group.members.map((id) => memberMap.get(id)).filter(Boolean),
      unreadCount: (group.unreadCounts && group.unreadCounts[uid]) || 0,
      isMuted: (group.mutedBy || []).includes(uid),
      lastMessage: lastMap.get(group.id) || null,
    };
  });
}

async function hydrateGroup(groupDoc, currentUserId) {
  const [hydrated] = await hydrateGroups([groupDoc], currentUserId);
  return hydrated;
}

exports.listGroups = asyncHandler(async (req, res) => {
  const groupDocs = await Group.find({ members: req.user._id }).sort({ updatedAt: -1 });
  const groups = await hydrateGroups(groupDocs, req.user._id);
  res.json({ groups });
});

exports.getGroup = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Group not found.' });
  }
  const group = await Group.findById(req.params.id);
  if (!group || !group.members.some((m) => m.toString() === req.user.id)) {
    return res.status(403).json({ error: 'Access denied to this group.' });
  }
  const hydrated = await hydrateGroup(group, req.user._id);
  res.json({ group: hydrated });
});

exports.createGroup = asyncHandler(async (req, res) => {
  const name = sanitizeString(req.body.name || '', 60);
  const description = sanitizeString(req.body.description || '', 280);
  const memberIds = Array.isArray(req.body.memberIds) ? req.body.memberIds : [];

  if (!name) return res.status(400).json({ error: 'Group name is required.' });

  const validCandidateIds = memberIds.filter((id) => isValidObjectId(id));
  const validUsers = validCandidateIds.length
    ? await User.find({ _id: { $in: validCandidateIds } }).select('_id')
    : [];

  const uniqueMemberIds = Array.from(
    new Set([req.user.id, ...validUsers.map((u) => u._id.toString())])
  );

  const initials = getInitials(name, 'GR');

  const group = await Group.create({
    name,
    description,
    avatar: sanitizeAvatar(req.body.avatar) || makeAvatar(initials, '#6366f1'),
    creatorId: req.user._id,
    admins: [req.user._id],
    members: uniqueMemberIds,
    pinnedMessageIds: [],
    mutedBy: [],
    unreadCounts: Object.fromEntries(uniqueMemberIds.map((id) => [id, 0])),
  });

  uniqueMemberIds.forEach((uid) => joinUserToRoom(uid, `group:${group.id}`));

  const hydrated = await hydrateGroup(group, req.user._id);

  await Promise.all(
    uniqueMemberIds.map(async (uid) => {
      emitToUser(uid, 'group:created', { group: hydrated });
      if (uid !== req.user.id) {
        const notif = await Notification.create({
          userId: uid,
          type: 'group',
          title: `Added to group "${group.name}"`,
          body: `${req.user.name} added you to ${group.name}.`,
          link: `/app/groups/${group.id}`,
          actorId: req.user._id,
          read: false,
        });
        emitToUser(uid, 'notification:new', { notification: notif.toJSON() });
      }
    })
  );

  res.status(201).json({ group: hydrated });
});

exports.updateGroup = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Group not found.' });
  }
  const group = await Group.findById(req.params.id);
  if (!group || !group.members.some((m) => m.toString() === req.user.id)) {
    return res.status(403).json({ error: 'Access denied.' });
  }
  if (!group.admins.some((a) => a.toString() === req.user.id)) {
    return res.status(403).json({ error: 'Only group admins can edit group details.' });
  }

  if (req.body.name) group.name = sanitizeString(req.body.name, 60);
  if (req.body.description !== undefined) {
    group.description = sanitizeString(req.body.description, 280);
  }
  if (req.body.avatar !== undefined) {
    group.avatar = sanitizeAvatar(req.body.avatar) || group.avatar;
  }
  await group.save();

  const hydrated = await hydrateGroup(group, req.user._id);
  emitToRoom(`group:${group.id}`, 'group:updated', { group: stripUserFields(hydrated) });
  res.json({ group: hydrated });
});

exports.addMember = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Group not found.' });
  }
  const group = await Group.findById(req.params.id);
  if (!group || !group.admins.some((a) => a.toString() === req.user.id)) {
    return res.status(403).json({ error: 'Only group admins can add members.' });
  }
  const { userId } = req.body;
  if (!userId || !isValidObjectId(userId)) {
    return res.status(400).json({ error: 'Valid userId required.' });
  }
  const userToAdd = await User.findById(userId);
  if (!userToAdd) return res.status(404).json({ error: 'User not found.' });

  if (!group.members.some((m) => m.toString() === userId)) {
    group.members.push(userToAdd._id);
    group.unreadCounts.set(userId, 0);
    await group.save();
    joinUserToRoom(userId, `group:${group.id}`);
    const forNewMember = await hydrateGroup(group, userToAdd._id);
    emitToUser(userId, 'group:created', { group: forNewMember });

    // A silently added member used to get no notification at all.
    const notif = await Notification.create({
      userId: userToAdd._id,
      type: 'group',
      title: `Added to group "${group.name}"`,
      body: `${req.user.name} added you to ${group.name}.`,
      link: `/app/groups/${group.id}`,
      actorId: req.user._id,
      read: false,
    });
    emitToUser(userId, 'notification:new', { notification: notif.toJSON() });
  }

  const hydrated = await hydrateGroup(group, req.user._id);
  emitToRoom(`group:${group.id}`, 'group:updated', { group: stripUserFields(hydrated) });
  res.json({ group: hydrated });
});

exports.removeMember = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Group not found.' });
  }
  const group = await Group.findById(req.params.id);
  if (!group) return res.status(404).json({ error: 'Group not found.' });

  const targetUserId = req.params.userId;
  if (!isValidObjectId(targetUserId)) {
    return res.status(400).json({ error: 'Valid member id is required.' });
  }
  const isSelfLeave = targetUserId === req.user.id;
  if (!isSelfLeave && !group.admins.some((a) => a.toString() === req.user.id)) {
    return res.status(403).json({ error: 'Only group admins can remove members.' });
  }
  if (!group.members.some((id) => id.toString() === targetUserId)) {
    return res.status(404).json({ error: 'User is not a group member.' });
  }

  group.members = group.members.filter((id) => id.toString() !== targetUserId);
  group.admins = group.admins.filter((id) => id.toString() !== targetUserId);
  // Per-user fields must not outlive the membership.
  group.mutedBy = group.mutedBy.filter((id) => id.toString() !== targetUserId);
  group.unreadCounts.delete(targetUserId);
  if (group.members.length > 0 && group.admins.length === 0) {
    group.admins.push(group.members[0]);
  }

  leaveUserFromRoom(targetUserId, `group:${group.id}`);
  emitToUser(targetUserId, 'group:removed', { groupId: group.id, groupName: group.name });

  // The last member leaving ends the group instead of leaving an empty shell.
  if (group.members.length === 0) {
    await Promise.all([
      Group.deleteOne({ _id: group._id }),
      Message.deleteMany({ targetType: 'group', targetId: group._id }),
    ]);
    return res.json({ deleted: true, groupId: group.id });
  }

  await group.save();
  const hydrated = await hydrateGroup(group, req.user._id);
  emitToRoom(`group:${group.id}`, 'group:updated', { group: stripUserFields(hydrated) });
  res.json({ group: hydrated });
});

exports.updateMemberRole = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Group not found.' });
  }
  const group = await Group.findById(req.params.id);
  if (!group || !group.admins.some((a) => a.toString() === req.user.id)) {
    return res.status(403).json({ error: 'Only group admins can promote or demote members.' });
  }
  const { userId, isAdmin } = req.body;
  if (!group.members.some((m) => m.toString() === userId)) {
    return res.status(404).json({ error: 'User is not a group member.' });
  }

  if (isAdmin) {
    if (!group.admins.some((a) => a.toString() === userId)) {
      group.admins.push(userId);
    }
  } else {
    if (group.admins.length <= 1 && group.admins.some((a) => a.toString() === userId)) {
      return res.status(400).json({ error: 'Group must keep at least one administrator.' });
    }
    group.admins = group.admins.filter((id) => id.toString() !== userId);
  }
  await group.save();

  const hydrated = await hydrateGroup(group, req.user._id);
  emitToRoom(`group:${group.id}`, 'group:updated', { group: stripUserFields(hydrated) });
  res.json({ group: hydrated });
});

exports.toggleMute = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Group not found.' });
  }
  const group = await Group.findById(req.params.id);
  if (!group || !group.members.some((m) => m.toString() === req.user.id)) {
    return res.status(403).json({ error: 'Access denied.' });
  }

  const muted = group.mutedBy.some((id) => id.toString() === req.user.id);
  if (muted) {
    group.mutedBy = group.mutedBy.filter((id) => id.toString() !== req.user.id);
  } else {
    group.mutedBy.push(req.user._id);
  }
  await group.save();

  res.json({ isMuted: !muted });
});

exports.markAsRead = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Group not found.' });
  }
  const group = await Group.findById(req.params.id);
  if (!group || !group.members.some((m) => m.toString() === req.user.id)) {
    return res.status(403).json({ error: 'Access denied.' });
  }
  group.unreadCounts.set(req.user.id, 0);
  await group.save();

  await Message.updateMany(
    { targetType: 'group', targetId: group._id },
    { $addToSet: { readBy: req.user._id, deliveredTo: req.user._id } }
  );
  emitToRoom(`group:${group.id}`, 'message:read', {
    targetType: 'group',
    targetId: group.id,
    userId: req.user.id,
  });

  res.json({ unreadCount: 0 });
});
