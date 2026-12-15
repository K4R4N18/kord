const Message = require('../models/Message');
const Conversation = require('../models/Conversation');
const Group = require('../models/Group');
const Team = require('../models/Team');
const Channel = require('../models/Channel');
const asyncHandler = require('../utils/asyncHandler');
const { canAccessTarget } = require('../services/permissions');

const DEFAULT_LIMIT = 30;
const MAX_LIMIT = 50;

function findVoiceAttachment(attachments = []) {
  return attachments.find((att) => att && att.kind === 'voice') || null;
}

exports.getVoiceInbox = asyncHandler(async (req, res) => {
  const uid = req.user.id;
  const parsedLimit = Number.parseInt(req.query.limit, 10);
  const limit = Math.min(
    Math.max(Number.isFinite(parsedLimit) ? parsedLimit : DEFAULT_LIMIT, 1),
    MAX_LIMIT
  );

  const [conversations, groups, teams] = await Promise.all([
    Conversation.find({ participants: req.user._id }).populate('participants', 'name avatar'),
    Group.find({ members: req.user._id }).select('name avatar'),
    Team.find({ 'members.userId': req.user._id }).select('name'),
  ]);

  const teamIds = teams.map((team) => team._id);
  const channels = teamIds.length
    ? await Channel.find({ teamId: { $in: teamIds } }).select('name teamId')
    : [];

  const dmIds = conversations.map((c) => c._id);
  const groupIds = groups.map((g) => g._id);
  const channelIds = channels.map((c) => c._id);

  const scope = [];
  if (dmIds.length) scope.push({ targetType: 'dm', targetId: { $in: dmIds } });
  if (groupIds.length) scope.push({ targetType: 'group', targetId: { $in: groupIds } });
  if (channelIds.length) scope.push({ targetType: 'channel', targetId: { $in: channelIds } });

  if (!scope.length) {
    return res.json({ items: [], total: 0 });
  }

  const messages = await Message.find({
    deleted: false,
    senderId: { $ne: req.user._id },
    'attachments.kind': 'voice',
    $or: scope,
  })
    .sort({ createdAt: -1 })
    .limit(limit * 3)
    .populate('senderId', 'name username avatar title');

  const targetMeta = new Map();
  conversations.forEach((conv) => {
    const peer = (conv.participants || []).find(
      (participant) => (participant._id || participant).toString() !== uid
    );
    targetMeta.set(`dm:${conv.id}`, {
      // The row already shows the sender, so the target reads "Direct message".
      label: 'Direct message',
      sublabel: peer?.name || 'Direct message',
      targetType: 'dm',
    });
  });
  groups.forEach((group) => {
    targetMeta.set(`group:${group.id}`, {
      label: group.name,
      sublabel: 'Group chat',
      targetType: 'group',
    });
  });
  const teamNames = new Map(teams.map((team) => [team.id, team.name]));
  channels.forEach((channel) => {
    targetMeta.set(`channel:${channel.id}`, {
      label: `#${channel.name}`,
      sublabel: teamNames.get(channel.teamId.toString()) || 'Team channel',
      targetType: 'channel',
    });
  });

  // Re-check access once per distinct target, even though the query is already scoped.
  const accessCache = new Map();
  const canReadTarget = async (targetType, targetId) => {
    const key = `${targetType}:${targetId}`;
    if (!accessCache.has(key)) {
      accessCache.set(key, (await canAccessTarget(uid, targetType, targetId)).ok);
    }
    return accessCache.get(key);
  };

  const items = [];

  for (const message of messages) {
    if (items.length >= limit) break;
    const targetId = message.targetId.toString();
    const targetKey = `${message.targetType}:${targetId}`;

    if (!(await canReadTarget(message.targetType, targetId))) continue;

    const attachment = findVoiceAttachment(message.attachments);
    if (!attachment) continue;

    const meta = targetMeta.get(targetKey) || {
      label: 'Conversation',
      sublabel: '',
      targetType: message.targetType,
    };

    items.push({
      messageId: message.id,
      targetType: message.targetType,
      targetId: message.targetId.toString(),
      targetLabel: meta.label,
      targetSublabel: meta.sublabel,
      createdAt: message.createdAt,
      sender: message.senderId?.toJSON ? message.senderId.toJSON() : null,
      attachment,
    });
  }

  res.json({ items, total: items.length });
});
