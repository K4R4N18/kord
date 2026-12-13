const Invitation = require('../models/Invitation');
const Team = require('../models/Team');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { isValidObjectId } = require('../models/schemaHelpers');
const { generateSecureToken } = require('../utils/crypto');
const { sanitizeString } = require('../utils/sanitize');
const { hasTeamRole } = require('../services/permissions');
const { emitToUser, emitToRoom, joinUserToRoom } = require('../services/realtime');
const asyncHandler = require('../utils/asyncHandler');
const { withLock } = require('../utils/keyLock');

function positiveInt(value, fallback, max) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, max);
}

async function hydrateInvitations(invDocs) {
  if (!invDocs.length) return [];

  const teamIds = Array.from(new Set(invDocs.map((i) => i.teamId.toString())));
  const userIds = Array.from(
    new Set(
      invDocs
        .flatMap((i) => [i.invitedBy?.toString(), i.invitedUserId?.toString()])
        .filter(Boolean)
    )
  );

  const [teams, users] = await Promise.all([
    Team.find({ _id: { $in: teamIds } }),
    User.find({ _id: { $in: userIds } }),
  ]);

  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const userMap = new Map(users.map((u) => [u.id, u.toJSON()]));

  return invDocs.map((doc) => {
    const inv = doc.toJSON();
    const team = teamMap.get(inv.teamId);
    const isExpired = inv.expiresAt ? new Date(inv.expiresAt) < new Date() : false;
    const limitReached = inv.maxUses ? inv.uses >= inv.maxUses : false;

    return {
      ...inv,
      team: team
        ? {
            id: team.id,
            name: team.name,
            description: team.description,
            avatar: team.avatar,
            memberCount: team.members.length,
          }
        : null,
      inviter: userMap.get(inv.invitedBy) || null,
      invitee: inv.invitedUserId ? userMap.get(inv.invitedUserId) || null : null,
      isExpired,
      limitReached,
      isValid: inv.status === 'pending' && !isExpired && !limitReached,
    };
  });
}

async function hydrateInvitation(doc) {
  const [res] = await hydrateInvitations([doc]);
  return res;
}

// Public payload for the unauthenticated invite page: no emails or account objects.
function toPublicInvitation(inv) {
  const team = inv.team || null;
  return {
    teamId: inv.teamId,
    team: team
      ? {
          id: team.id,
          name: team.name,
          description: team.description,
          avatar: team.avatar,
          memberCount: team.memberCount,
        }
      : null,
    role: inv.role,
    type: inv.type,
    status: inv.status,
    expiresAt: inv.expiresAt,
    isExpired: inv.isExpired,
    limitReached: inv.limitReached,
    isValid: inv.isValid,
    inviter: inv.inviter ? { name: inv.inviter.name, avatar: inv.inviter.avatar } : null,
  };
}

function isDirectRecipient(inv, user) {
  if (inv.type !== 'direct') return true;
  if (inv.invitedUserId) return inv.invitedUserId.toString() === user.id;
  return Boolean(inv.invitedEmail) && inv.invitedEmail.toLowerCase() === (user.email || '').toLowerCase();
}

exports.listTeamInvitations = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.teamId)) {
    return res.status(404).json({ error: 'Workspace not found.' });
  }
  const team = await Team.findById(req.params.teamId);
  if (!team || !hasTeamRole(team, req.user._id, 'Moderator')) {
    return res.status(403).json({ error: 'Only Moderators, Admins, or Owner can view invitations.' });
  }
  const docs = await Invitation.find({ teamId: team._id }).sort({ createdAt: -1 });
  const invitations = await hydrateInvitations(docs);
  res.json({ invitations });
});

exports.listMyInvitations = asyncHandler(async (req, res) => {
  const email = (req.user.email || '').toLowerCase();
  const docs = await Invitation.find({
    status: 'pending',
    $or: [{ invitedUserId: req.user._id }, { invitedEmail: email }],
  }).sort({ createdAt: -1 });
  const invitations = await hydrateInvitations(docs);
  res.json({ invitations });
});

exports.createInvitation = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.teamId)) {
    return res.status(404).json({ error: 'Workspace not found.' });
  }
  const team = await Team.findById(req.params.teamId);
  if (!team || !hasTeamRole(team, req.user._id, 'Admin')) {
    return res.status(403).json({ error: 'Only Admins or Owner can send invitations.' });
  }

  const type = req.body.type === 'link' ? 'link' : 'direct';
  const role = ['Admin', 'Moderator', 'Member'].includes(req.body.role) ? req.body.role : 'Member';
  const expiresInDays = positiveInt(req.body.expiresInDays, 7, 90);
  const maxUses = type === 'link' ? positiveInt(req.body.maxUses, 10, 500) : 1;

  // A bad date string used to save Invalid Date and make the invite unusable.
  let expiresAt;
  if (req.body.expiresAt) {
    expiresAt = new Date(req.body.expiresAt);
    if (!Number.isFinite(expiresAt.getTime())) {
      return res.status(400).json({ error: 'expiresAt must be a valid date.' });
    }
    if (expiresAt <= new Date()) {
      return res.status(400).json({ error: 'expiresAt must be in the future.' });
    }
  } else {
    expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);
  }

  let targetUser = null;
  let invitedEmail = null;

  if (type === 'direct') {
    const query = sanitizeString(
      req.body.identifier || req.body.email || req.body.username || '',
      120
    ).toLowerCase();
    if (!query) {
      return res.status(400).json({ error: 'Provide an email or username to invite.' });
    }
    targetUser = await User.findOne({ $or: [{ email: query }, { username: query }] });
    invitedEmail = targetUser ? targetUser.email : query;

    if (targetUser && team.members.some((m) => m.userId.toString() === targetUser.id)) {
      return res.status(409).json({ error: `${targetUser.name} is already a member of this workspace.` });
    }
  }

  const invitation = await Invitation.create({
    teamId: team._id,
    invitedBy: req.user._id,
    invitedUserId: targetUser ? targetUser._id : null,
    invitedEmail,
    role,
    token: generateSecureToken(18),
    type,
    status: 'pending',
    maxUses,
    uses: 0,
    expiresAt,
  });

  const hydrated = await hydrateInvitation(invitation);

  if (targetUser) {
    const notif = await Notification.create({
      userId: targetUser._id,
      type: 'team_invite',
      title: `Team invitation: ${team.name}`,
      body: `${req.user.name} invited you to join ${team.name} as ${role}.`,
      link: `/invite/${invitation.token}`,
      actorId: req.user._id,
      read: false,
    });
    emitToUser(targetUser.id, 'notification:new', { notification: notif.toJSON() });
    emitToUser(targetUser.id, 'invitation:received', { invitation: hydrated });
  }

  res.status(201).json({ invitation: hydrated });
});

exports.getInvitationByToken = asyncHandler(async (req, res) => {
  const inv = await Invitation.findOne({ token: req.params.token });
  if (!inv) return res.status(404).json({ error: 'Invitation link not found or invalid.' });
  const hydrated = await hydrateInvitation(inv);
  res.json({ invitation: toPublicInvitation(hydrated) });
});

// Uses are counted by read-modify-write, so two clicks must not run at once.
exports.acceptInvitation = asyncHandler((req, res) =>
  withLock(`invite:${req.params.token}`, () => acceptInvitationLocked(req, res))
);

async function acceptInvitationLocked(req, res) {
  const inv = await Invitation.findOne({ token: req.params.token });
  if (!inv) return res.status(404).json({ error: 'Invitation not found.' });

  const hydrated = await hydrateInvitation(inv);
  if (!hydrated.isValid) {
    return res
      .status(400)
      .json({ error: 'This invitation has expired, been revoked, or reached its usage limit.' });
  }

  if (!isDirectRecipient(inv, req.user)) {
    return res.status(403).json({ error: 'This invitation was issued to another user.' });
  }

  const team = await Team.findById(inv.teamId);
  if (!team) return res.status(404).json({ error: 'Workspace no longer exists.' });

  if (!team.members.some((m) => m.userId.toString() === req.user.id)) {
    team.members.push({
      userId: req.user._id,
      role: inv.role || 'Member',
      joinedAt: new Date(),
    });
    await team.save();
  }

  // The member's open sockets must start receiving team events right away.
  joinUserToRoom(req.user.id, `team:${team.id}`);

  const nextUses = (inv.uses || 0) + 1;
  if (inv.type === 'link' && nextUses > inv.maxUses) {
    // Someone else took the last use while this request was waiting.
    return res
      .status(400)
      .json({ error: 'This invitation has reached its usage limit.' });
  }
  inv.uses = nextUses;
  if (inv.type === 'direct' || inv.uses >= inv.maxUses) {
    inv.status = 'accepted';
  }
  await inv.save();

  emitToRoom(`team:${team.id}`, 'team:updated', { teamId: team.id });

  const notif = await Notification.create({
    userId: inv.invitedBy,
    type: 'invite_accepted',
    title: `${req.user.name} joined ${team.name}`,
    body: `${req.user.name} accepted the invitation and joined as ${inv.role || 'Member'}.`,
    link: `/app/teams/${team.id}/members`,
    actorId: req.user._id,
    read: false,
  });
  emitToUser(inv.invitedBy.toString(), 'notification:new', { notification: notif.toJSON() });

  res.json({
    teamId: team.id,
    teamName: team.name,
    invitation: await hydrateInvitation(inv),
  });
}

exports.rejectInvitation = asyncHandler(async (req, res) => {
  const inv = await Invitation.findOne({ token: req.params.token });
  if (!inv) return res.status(404).json({ error: 'Invitation not found.' });
  if (inv.type !== 'direct' || inv.status !== 'pending') {
    return res.status(400).json({ error: 'Only a pending direct invitation can be rejected.' });
  }
  if (!isDirectRecipient(inv, req.user)) {
    return res.status(403).json({ error: 'Cannot reject another user’s invitation.' });
  }
  inv.status = 'rejected';
  await inv.save();
  res.json({ invitation: await hydrateInvitation(inv) });
});

exports.revokeInvitation = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Invitation not found.' });
  }
  const inv = await Invitation.findById(req.params.id);
  if (!inv) return res.status(404).json({ error: 'Invitation not found.' });
  const team = await Team.findById(inv.teamId);
  if (!team || !hasTeamRole(team, req.user._id, 'Admin')) {
    return res.status(403).json({ error: 'Only Admins or Owner can revoke invitations.' });
  }
  inv.status = 'revoked';
  await inv.save();
  res.json({ invitation: await hydrateInvitation(inv) });
});
