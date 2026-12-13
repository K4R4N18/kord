const Conversation = require('../models/Conversation');
const Group = require('../models/Group');
const Channel = require('../models/Channel');
const Team = require('../models/Team');
const { isValidObjectId } = require('../models/schemaHelpers');

const ROLE_WEIGHT = {
  Owner: 4,
  Admin: 3,
  Moderator: 2,
  Member: 1,
};

function getTeamMemberRole(team, userId) {
  if (!team) return null;
  const uid = userId.toString();
  const entry = (team.members || []).find((m) => m.userId?.toString() === uid);
  return entry ? entry.role : null;
}

function hasTeamRole(team, userId, minRole = 'Member') {
  const role = getTeamMemberRole(team, userId);
  if (!role) return false;
  return (ROLE_WEIGHT[role] || 0) >= (ROLE_WEIGHT[minRole] || 0);
}

async function canAccessTarget(userId, targetType, targetId) {
  if (!isValidObjectId(targetId)) {
    return { ok: false, status: 400, error: 'Invalid target identifier.' };
  }
  const uid = userId.toString();

  if (targetType === 'dm') {
    const conv = await Conversation.findById(targetId);
    if (!conv || !conv.participants.some((p) => p.toString() === uid)) {
      return { ok: false, status: 403, error: 'Access denied to private conversation.' };
    }
    return { ok: true, entity: conv };
  }

  if (targetType === 'group') {
    const group = await Group.findById(targetId);
    if (!group || !group.members.some((m) => m.toString() === uid)) {
      return { ok: false, status: 403, error: 'Access denied to group conversation.' };
    }
    return { ok: true, entity: group };
  }

  if (targetType === 'channel') {
    const channel = await Channel.findById(targetId);
    if (!channel) return { ok: false, status: 404, error: 'Channel not found.' };
    const team = await Team.findById(channel.teamId);
    if (!team || !hasTeamRole(team, uid, 'Member')) {
      return { ok: false, status: 403, error: 'You are not a member of this workspace.' };
    }
    return { ok: true, entity: channel, team };
  }

  return { ok: false, status: 400, error: 'Invalid target type.' };
}

async function canPostToTarget(userId, targetType, targetId) {
  const access = await canAccessTarget(userId, targetType, targetId);
  if (!access.ok) return access;

  if (targetType === 'channel') {
    const { entity: channel, team } = access;
    const role = getTeamMemberRole(team, userId);
    const allowed = channel.permissions?.writeRoles || ['Owner', 'Admin', 'Moderator', 'Member'];
    if (!allowed.includes(role)) {
      return {
        ok: false,
        status: 403,
        error: `Only ${allowed.join(', ')} can send messages in #${channel.name}.`,
      };
    }
  }
  return access;
}

module.exports = {
  getTeamMemberRole,
  hasTeamRole,
  canAccessTarget,
  canPostToTarget,
};
