const Team = require('../models/Team');
const Channel = require('../models/Channel');
const Invitation = require('../models/Invitation');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { isValidObjectId } = require('../models/schemaHelpers');
const { sanitizeString, sanitizeAvatar } = require('../utils/sanitize');
const { getInitials, makeAvatar } = require('../utils/avatar');
const { getTeamMemberRole, hasTeamRole } = require('../services/permissions');
const {
  emitToUser,
  emitToRoom,
  joinUserToRoom,
  leaveUserFromRoom,
} = require('../services/realtime');
const asyncHandler = require('../utils/asyncHandler');

// Role is per viewer, so a room broadcast must not carry the actor's role.
function stripPerUserFields(team) {
  if (!team) return team;
  const { myRole, ...shared } = team;
  return shared;
}

// One channel query and one user query for every team in the list.
async function hydrateTeams(teamDocs, currentUserId) {
  if (!teamDocs.length) return [];
  const plain = teamDocs.map((teamDoc) => teamDoc.toJSON());
  const teamIds = teamDocs.map((teamDoc) => teamDoc._id);
  const memberUserIds = new Set();
  plain.forEach((team) => (team.members || []).forEach((m) => memberUserIds.add(m.userId)));

  const [channels, users] = await Promise.all([
    Channel.find({ teamId: { $in: teamIds } }).sort({ createdAt: 1 }),
    memberUserIds.size ? User.find({ _id: { $in: Array.from(memberUserIds) } }) : Promise.resolve([]),
  ]);

  const userMap = new Map(users.map((u) => [u.id, u.toJSON()]));
  const channelsByTeam = new Map();
  channels.forEach((channel) => {
    const key = channel.teamId.toString();
    if (!channelsByTeam.has(key)) channelsByTeam.set(key, []);
    channelsByTeam.get(key).push(channel.toJSON());
  });

  return plain.map((team, index) => ({
    ...team,
    myRole: getTeamMemberRole(teamDocs[index], currentUserId),
    channels: channelsByTeam.get(team.id) || [],
    members: (team.members || [])
      .map((m) => {
        const user = userMap.get(m.userId);
        return user ? { ...m, user } : null;
      })
      .filter(Boolean),
  }));
}

async function hydrateTeam(teamDoc, currentUserId) {
  const [hydrated] = await hydrateTeams([teamDoc], currentUserId);
  return hydrated;
}

exports.listTeams = asyncHandler(async (req, res) => {
  const teamDocs = await Team.find({ 'members.userId': req.user._id }).sort({ createdAt: 1 });
  const teams = await hydrateTeams(teamDocs, req.user._id);
  res.json({ teams });
});

exports.getTeam = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Workspace not found.' });
  }
  const team = await Team.findById(req.params.id);
  if (!team || !hasTeamRole(team, req.user._id, 'Member')) {
    return res.status(403).json({ error: 'Access denied to this workspace.' });
  }
  const hydrated = await hydrateTeam(team, req.user._id);
  res.json({ team: hydrated });
});

exports.createTeam = asyncHandler(async (req, res) => {
  const name = sanitizeString(req.body.name || '', 60);
  const description = sanitizeString(req.body.description || '', 280);

  if (!name) return res.status(400).json({ error: 'Workspace name is required.' });

  const initials = getInitials(name, 'TM');

  const team = await Team.create({
    name,
    description,
    avatar: sanitizeAvatar(req.body.avatar) || makeAvatar(initials, '#6366f1'),
    ownerId: req.user._id,
    members: [{ userId: req.user._id, role: 'Owner', joinedAt: new Date() }],
  });

  const defaultChannels = [
    { name: 'general', type: 'text', description: 'General team discussions and daily updates.' },
    {
      name: 'announcements',
      type: 'text',
      description: 'Workspace announcements (Owner & Admins only).',
      writeRoles: ['Owner', 'Admin'],
    },
    { name: 'development', type: 'text', description: 'Technical discussions and engineering.' },
    { name: 'design', type: 'text', description: 'UI specs, design critiques, and assets.' },
    { name: 'random', type: 'text', description: 'Casual conversations and watercooler chat.' },
    { name: 'help', type: 'text', description: 'Questions, setup help, and troubleshooting.' },
    { name: 'voice-lounge', type: 'voice', description: 'Drop-in team voice room.' },
  ];

  await Channel.insertMany(
    defaultChannels.map((ch) => ({
      teamId: team._id,
      name: ch.name,
      type: ch.type,
      description: ch.description,
      permissions: { writeRoles: ch.writeRoles || ['Owner', 'Admin', 'Moderator', 'Member'] },
      pinnedMessageIds: [],
      activeVoiceMembers: [],
    }))
  );

  joinUserToRoom(req.user.id, `team:${team.id}`);

  const hydrated = await hydrateTeam(team, req.user._id);
  res.status(201).json({ team: hydrated });
});

exports.updateTeam = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Workspace not found.' });
  }
  const team = await Team.findById(req.params.id);
  if (!team || !hasTeamRole(team, req.user._id, 'Admin')) {
    return res.status(403).json({ error: 'Only Owner or Admins can update workspace settings.' });
  }
  if (req.body.name) team.name = sanitizeString(req.body.name, 60);
  if (req.body.description !== undefined) {
    team.description = sanitizeString(req.body.description, 280);
  }
  if (req.body.avatar !== undefined) {
    team.avatar = sanitizeAvatar(req.body.avatar) || team.avatar;
  }
  await team.save();

  const hydrated = await hydrateTeam(team, req.user._id);
  emitToRoom(`team:${team.id}`, 'team:updated', { team: stripPerUserFields(hydrated) });
  res.json({ team: hydrated });
});

exports.updateMemberRole = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Workspace not found.' });
  }
  const team = await Team.findById(req.params.id);
  if (!team || !hasTeamRole(team, req.user._id, 'Admin')) {
    return res.status(403).json({ error: 'Insufficient permissions to change member roles.' });
  }

  const targetId = req.params.userId;
  const newRole = req.body.role;
  const validRoles = ['Admin', 'Moderator', 'Member'];
  if (!validRoles.includes(newRole)) {
    return res.status(400).json({ error: 'Role must be Admin, Moderator, or Member.' });
  }

  const targetMember = team.members.find((m) => m.userId.toString() === targetId);
  if (!targetMember) return res.status(404).json({ error: 'Member not found in workspace.' });
  if (targetMember.role === 'Owner') {
    return res.status(400).json({ error: 'Use ownership transfer to change the workspace Owner.' });
  }

  const actorRole = getTeamMemberRole(team, req.user._id);
  if (actorRole !== 'Owner' && newRole === 'Admin') {
    return res.status(403).json({ error: 'Only the workspace Owner can promote to Admin.' });
  }

  targetMember.role = newRole;
  await team.save();

  const hydrated = await hydrateTeam(team, req.user._id);
  emitToRoom(`team:${team.id}`, 'team:updated', { team: stripPerUserFields(hydrated) });
  res.json({ team: hydrated });
});

exports.removeMember = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Workspace not found.' });
  }
  const team = await Team.findById(req.params.id);
  if (!team) return res.status(404).json({ error: 'Workspace not found.' });

  const targetId = req.params.userId;
  if (!isValidObjectId(targetId)) {
    return res.status(400).json({ error: 'Valid member id is required.' });
  }
  const isSelf = targetId === req.user.id;
  if (team.ownerId.toString() === targetId) {
    return res.status(400).json({ error: 'Workspace Owner cannot leave without transferring ownership first.' });
  }
  if (!team.members.some((m) => m.userId.toString() === targetId)) {
    return res.status(404).json({ error: 'Member not found in workspace.' });
  }

  if (!isSelf && !hasTeamRole(team, req.user._id, 'Admin')) {
    return res.status(403).json({ error: 'Only Admins or Owner can remove team members.' });
  }

  team.members = team.members.filter((m) => m.userId.toString() !== targetId);
  await team.save();

  // Stop live events for a removed member on sockets that are already open.
  leaveUserFromRoom(targetId, `team:${team.id}`);
  const teamChannels = await Channel.find({ teamId: team._id }).select('_id');
  teamChannels.forEach((ch) => leaveUserFromRoom(targetId, `channel:${ch.id}`));

  emitToUser(targetId, 'team:removed', { teamId: team.id, teamName: team.name });
  const hydrated = await hydrateTeam(team, req.user._id);
  emitToRoom(`team:${team.id}`, 'team:updated', { team: stripPerUserFields(hydrated) });
  res.json({ team: hydrated });
});

exports.deleteTeam = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Workspace not found.' });
  }
  const team = await Team.findById(req.params.id);
  if (!team) return res.status(404).json({ error: 'Workspace not found.' });
  if (team.ownerId.toString() !== req.user.id) {
    return res.status(403).json({ error: 'Only the workspace Owner can delete it.' });
  }

  const channels = await Channel.find({ teamId: team._id }).select('_id');
  const channelIds = channels.map((channel) => channel._id);

  await Promise.all([
    Message.deleteMany({ targetType: 'channel', targetId: { $in: channelIds } }),
    Channel.deleteMany({ teamId: team._id }),
    Invitation.deleteMany({ teamId: team._id }),
  ]);

  // Close the rooms for every member before the workspace row is gone.
  const memberIds = team.members.map((member) => member.userId.toString());
  memberIds.forEach((uid) => {
    leaveUserFromRoom(uid, `team:${team.id}`);
    channelIds.forEach((channelId) => leaveUserFromRoom(uid, `channel:${channelId.toString()}`));
    if (uid !== req.user.id) {
      emitToUser(uid, 'team:removed', { teamId: team.id, teamName: team.name });
    }
  });

  await Team.deleteOne({ _id: team._id });
  res.json({ deleted: true, teamId: team.id });
});

exports.transferOwnership = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Workspace not found.' });
  }
  const team = await Team.findById(req.params.id);
  if (!team) return res.status(404).json({ error: 'Workspace not found.' });
  if (team.ownerId.toString() !== req.user.id) {
    return res.status(403).json({ error: 'Only the current Owner can transfer ownership.' });
  }

  const { newOwnerId } = req.body;
  const targetMember = team.members.find((m) => m.userId.toString() === newOwnerId);
  const currentOwnerMember = team.members.find((m) => m.userId.toString() === req.user.id);
  if (!targetMember || newOwnerId === req.user.id) {
    return res.status(400).json({ error: 'Select a valid existing member to transfer ownership.' });
  }
  // The owner id can point at a member row that was removed earlier.
  if (!currentOwnerMember) {
    return res.status(409).json({
      error: 'Your Owner member entry is missing. Ask another Admin to fix the workspace.',
    });
  }

  targetMember.role = 'Owner';
  currentOwnerMember.role = 'Admin';
  team.ownerId = targetMember.userId;
  await team.save();

  const notif = await Notification.create({
    userId: targetMember.userId,
    type: 'team',
    title: `You are now Owner of ${team.name}`,
    body: `${req.user.name} transferred workspace ownership to you.`,
    link: `/app/teams/${team.id}/members`,
    actorId: req.user._id,
    read: false,
  });
  emitToUser(newOwnerId, 'notification:new', { notification: notif.toJSON() });

  const hydrated = await hydrateTeam(team, req.user._id);
  emitToRoom(`team:${team.id}`, 'team:updated', { team: stripPerUserFields(hydrated) });
  res.json({ team: hydrated });
});
