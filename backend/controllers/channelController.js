const Channel = require('../models/Channel');
const Team = require('../models/Team');
const Message = require('../models/Message');
const { isValidObjectId } = require('../models/schemaHelpers');
const { sanitizeString } = require('../utils/sanitize');
const { hasTeamRole } = require('../services/permissions');
const { emitToRoom } = require('../services/realtime');
const asyncHandler = require('../utils/asyncHandler');
const { withLock } = require('../utils/keyLock');

const VALID_WRITE_ROLES = ['Owner', 'Admin', 'Moderator', 'Member'];

// Unknown role names would silently lock writers out of a channel.
function sanitizeWriteRoles(value) {
  if (!Array.isArray(value) || value.length === 0) return null;
  const kept = [...new Set(value.filter((role) => VALID_WRITE_ROLES.includes(role)))];
  return kept.length ? kept : [];
}

exports.listTeamChannels = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.teamId)) {
    return res.status(404).json({ error: 'Workspace not found.' });
  }
  const team = await Team.findById(req.params.teamId);
  if (!team || !hasTeamRole(team, req.user._id, 'Member')) {
    return res.status(403).json({ error: 'Access denied.' });
  }
  const channels = await Channel.find({ teamId: team._id }).sort({ createdAt: 1 });
  res.json({ channels: channels.map((c) => c.toJSON()) });
});

exports.createChannel = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.teamId)) {
    return res.status(404).json({ error: 'Workspace not found.' });
  }
  const team = await Team.findById(req.params.teamId);
  if (!team || !hasTeamRole(team, req.user._id, 'Admin')) {
    return res.status(403).json({ error: 'Only Admins or Owner can create channels.' });
  }

  const rawName = sanitizeString(req.body.name || '', 40)
    .toLowerCase()
    .replace(/[^a-z0-9-_ ]/g, '')
    .replace(/\s+/g, '-');
  const type = req.body.type === 'voice' ? 'voice' : 'text';
  const description = sanitizeString(req.body.description || '', 240);
  const requestedRoles = sanitizeWriteRoles(req.body.writeRoles);
  if (requestedRoles && requestedRoles.length === 0) {
    return res
      .status(400)
      .json({ error: 'writeRoles must use Owner, Admin, Moderator or Member.' });
  }
  const writeRoles = requestedRoles || VALID_WRITE_ROLES.slice();

  if (!rawName) return res.status(400).json({ error: 'Channel name is required.' });

  // Names must stay unique per workspace, or the channel list shows identical rows.
  const duplicate = await Channel.findOne({ teamId: team._id, name: rawName }).select('_id');
  if (duplicate) {
    return res.status(409).json({ error: `#${rawName} already exists in this workspace.` });
  }

  const channel = await Channel.create({
    teamId: team._id,
    name: rawName,
    type,
    description,
    permissions: { writeRoles },
    pinnedMessageIds: [],
    activeVoiceMembers: [],
  });

  const json = channel.toJSON();
  emitToRoom(`team:${team.id}`, 'channel:created', { channel: json });
  res.status(201).json({ channel: json });
});

exports.updateChannel = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Channel not found.' });
  }
  const channel = await Channel.findById(req.params.id);
  if (!channel) return res.status(404).json({ error: 'Channel not found.' });
  const team = await Team.findById(channel.teamId);
  if (!team || !hasTeamRole(team, req.user._id, 'Admin')) {
    return res.status(403).json({ error: 'Only Admins or Owner can update channels.' });
  }

  if (req.body.name) {
    const nextName = sanitizeString(req.body.name, 40)
      .toLowerCase()
      .replace(/[^a-z0-9-_ ]/g, '')
      .replace(/\s+/g, '-');
    if (!nextName) return res.status(400).json({ error: 'Channel name is required.' });
    if (nextName !== channel.name) {
      const duplicate = await Channel.findOne({
        teamId: channel.teamId,
        name: nextName,
        _id: { $ne: channel._id },
      }).select('_id');
      if (duplicate) {
        return res.status(409).json({ error: `#${nextName} already exists in this workspace.` });
      }
    }
    channel.name = nextName;
  }
  if (req.body.description !== undefined) {
    channel.description = sanitizeString(req.body.description, 240);
  }
  if (Array.isArray(req.body.writeRoles) && req.body.writeRoles.length) {
    const nextRoles = sanitizeWriteRoles(req.body.writeRoles);
    if (nextRoles.length === 0) {
      return res
        .status(400)
        .json({ error: 'writeRoles must use Owner, Admin, Moderator or Member.' });
    }
    channel.permissions = { writeRoles: nextRoles };
  }
  await channel.save();

  const json = channel.toJSON();
  emitToRoom(`team:${team.id}`, 'channel:updated', { channel: json });
  res.json({ channel: json });
});

exports.deleteChannel = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Channel not found.' });
  }
  const channel = await Channel.findById(req.params.id);
  if (!channel) return res.status(404).json({ error: 'Channel not found.' });
  const team = await Team.findById(channel.teamId);
  if (!team || !hasTeamRole(team, req.user._id, 'Admin')) {
    return res.status(403).json({ error: 'Only Admins or Owner can delete channels.' });
  }

  // Two deletes at once must not remove the last two channels: serialise per team.
  const deleted = await withLock(`team-channels:${team.id}`, async () => {
    const count = await Channel.countDocuments({ teamId: team._id });
    if (count <= 1) return false;
    await Promise.all([
      Channel.deleteOne({ _id: channel._id }),
      Message.deleteMany({ targetType: 'channel', targetId: channel._id }),
    ]);
    return true;
  });

  if (!deleted) {
    return res.status(400).json({ error: 'Workspace must have at least one channel.' });
  }

  emitToRoom(`team:${team.id}`, 'channel:deleted', {
    channelId: channel.id,
    teamId: team.id,
  });
  res.json({ deleted: true, channelId: channel.id });
});
