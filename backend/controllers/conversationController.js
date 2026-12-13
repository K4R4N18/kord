const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const User = require('../models/User');
const { isValidObjectId } = require('../models/schemaHelpers');
const { joinUserToRoom, emitToRoom, emitToUser } = require('../services/realtime');
const asyncHandler = require('../utils/asyncHandler');
const { withLock } = require('../utils/keyLock');

// One peer lookup and one last-message query for the whole list, not per thread.
async function hydrateConversations(convDocs, currentUserId) {
  if (!convDocs.length) return [];
  const uid = currentUserId.toString();
  const peerIds = new Set();

  convDocs.forEach((convDoc) => {
    (convDoc.participants || []).forEach((participant) => {
      const id = participant._id ? participant._id.toString() : participant.toString();
      if (id !== uid) peerIds.add(id);
    });
  });

  const [peerDocs, lastRows] = await Promise.all([
    peerIds.size ? User.find({ _id: { $in: Array.from(peerIds) } }) : Promise.resolve([]),
    Message.aggregate([
      { $match: { targetType: 'dm', targetId: { $in: convDocs.map((c) => c._id) } } },
      { $sort: { createdAt: -1 } },
      { $group: { _id: '$targetId', doc: { $first: '$$ROOT' } } },
    ]),
  ]);

  const peerMap = new Map(peerDocs.map((peer) => [peer.id, peer.toJSON()]));
  const lastMap = new Map(
    lastRows.map((row) => [row._id.toString(), Message.hydrate(row.doc).toJSON()])
  );

  return convDocs.map((convDoc) => {
    const conv = convDoc.toJSON();
    const peerId = conv.participants.find((id) => id !== uid) || uid;
    return {
      ...conv,
      peer: peerMap.get(peerId) || null,
      unreadCount: (conv.unreadCounts && conv.unreadCounts[uid]) || 0,
      lastMessage: lastMap.get(conv.id) || null,
    };
  });
}

async function hydrateConversation(convDoc, currentUserId) {
  const [hydrated] = await hydrateConversations([convDoc], currentUserId);
  return hydrated;
}

exports.listConversations = asyncHandler(async (req, res) => {
  const convDocs = await Conversation.find({ participants: req.user._id }).sort({ updatedAt: -1 });
  const conversations = await hydrateConversations(convDocs, req.user._id);
  res.json({ conversations });
});

exports.startOrGetConversation = asyncHandler(async (req, res) => {
  const { userId } = req.body;
  if (!userId || !isValidObjectId(userId)) {
    return res.status(400).json({ error: 'Valid target userId is required.' });
  }
  if (userId === req.user.id) {
    return res.status(400).json({ error: 'Cannot start a DM with yourself.' });
  }

  const peer = await User.findById(userId);
  if (!peer) return res.status(404).json({ error: 'User not found.' });

  // Two people can open the same DM at the same moment: serialise the find-or-create.
  const dmKey = [req.user.id, peer.id].sort().join(':');
  const conv = await withLock(`dm:${dmKey}`, async () => {
    const existing = await Conversation.findOne({
      type: 'dm',
      participants: { $all: [req.user._id, peer._id], $size: 2 },
    });
    if (existing) return existing;
    return Conversation.create({
      type: 'dm',
      participants: [req.user._id, peer._id],
      pinnedMessageIds: [],
      unreadCounts: { [req.user.id]: 0, [peer.id]: 0 },
      e2eeEnabled: false,
    });
  });

  // A conversation created after both users connected must join their open sockets.
  joinUserToRoom(req.user.id, `dm:${conv.id}`);
  joinUserToRoom(peer.id, `dm:${conv.id}`);

  const hydrated = await hydrateConversation(conv, req.user._id);
  res.json({ conversation: hydrated });
});

exports.getConversation = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Conversation not found.' });
  }
  const conv = await Conversation.findById(req.params.id);
  if (!conv || !conv.participants.some((p) => p.toString() === req.user.id)) {
    return res.status(403).json({ error: 'Access denied to this conversation.' });
  }
  const hydrated = await hydrateConversation(conv, req.user._id);
  res.json({ conversation: hydrated });
});

exports.toggleE2EE = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Conversation not found.' });
  }
  const conv = await Conversation.findById(req.params.id);
  if (!conv || !conv.participants.some((p) => p.toString() === req.user.id)) {
    return res.status(403).json({ error: 'Access denied to this conversation.' });
  }
  conv.e2eeEnabled = Boolean(req.body.enabled);
  await conv.save();

  // The other side must see the lock without reloading the page.
  const peerId = conv.participants.map((p) => p.toString()).find((p) => p !== req.user.id);
  if (peerId) {
    emitToUser(peerId, 'conversation:updated', {
      conversation: await hydrateConversation(conv, peerId),
    });
  }

  const hydrated = await hydrateConversation(conv, req.user._id);
  res.json({ conversation: hydrated });
});

exports.markAsRead = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Conversation not found.' });
  }
  const conv = await Conversation.findById(req.params.id);
  if (!conv || !conv.participants.some((p) => p.toString() === req.user.id)) {
    return res.status(403).json({ error: 'Access denied.' });
  }
  conv.unreadCounts.set(req.user.id, 0);
  await conv.save();

  await Message.updateMany(
    { targetType: 'dm', targetId: conv._id },
    { $addToSet: { readBy: req.user._id, deliveredTo: req.user._id } }
  );

  emitToRoom(`dm:${conv.id}`, 'message:read', {
    targetType: 'dm',
    targetId: conv.id,
    userId: req.user.id,
  });

  res.json({ unreadCount: 0 });
});
