const Call = require('../models/Call');
const User = require('../models/User');
const { isValidObjectId } = require('../models/schemaHelpers');
const { canAccessTarget } = require('../services/permissions');
const asyncHandler = require('../utils/asyncHandler');

const SCOPES = ['dm', 'group', 'channel'];

exports.listCalls = asyncHandler(async (req, res) => {
  const callDocs = await Call.find({
    $or: [{ initiatorId: req.user._id }, { participants: req.user._id }],
  })
    .sort({ startedAt: -1 })
    .limit(50);

  const userIds = Array.from(
    new Set(
      callDocs.flatMap((c) => [
        c.initiatorId.toString(),
        ...c.participants.map((p) => p.toString()),
      ])
    )
  );
  const users = userIds.length ? await User.find({ _id: { $in: userIds } }) : [];
  const userMap = new Map(users.map((u) => [u.id, u.toJSON()]));

  const calls = callDocs.map((doc) => {
    const c = doc.toJSON();
    return {
      ...c,
      initiator: userMap.get(c.initiatorId) || null,
      participantProfiles: c.participants.map((id) => userMap.get(id)).filter(Boolean),
    };
  });

  res.json({ calls });
});

exports.createCallRecord = asyncHandler(async (req, res) => {
  const { type = 'audio', scope = 'dm', targetId, participantIds = [] } = req.body;
  if (!SCOPES.includes(scope)) {
    return res.status(400).json({ error: 'scope must be dm, group or channel.' });
  }
  if (!targetId || !isValidObjectId(targetId)) {
    return res.status(400).json({ error: 'Valid targetId is required.' });
  }
  if (!Array.isArray(participantIds)) {
    return res.status(400).json({ error: 'participantIds must be a list.' });
  }

  const access = await canAccessTarget(req.user.id, scope, targetId);
  if (!access.ok) return res.status(access.status).json({ error: access.error });

  const validParticipants = participantIds.filter((id) => isValidObjectId(id));
  const call = await Call.create({
    type: type === 'video' ? 'video' : 'audio',
    scope,
    targetId,
    initiatorId: req.user._id,
    participants: Array.from(new Set([req.user.id, ...validParticipants])),
    status: 'ringing',
    startedAt: new Date(),
    endedAt: null,
    durationSeconds: 0,
  });
  res.status(201).json({ call: call.toJSON() });
});

exports.getCall = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Call not found.' });
  }
  const call = await Call.findById(req.params.id);
  if (!call) return res.status(404).json({ error: 'Call not found.' });

  const isParticipant =
    call.initiatorId.toString() === req.user.id ||
    call.participants.some((id) => id.toString() === req.user.id);
  if (!isParticipant) {
    return res.status(403).json({ error: 'You are not part of this call.' });
  }
  res.json({ call: call.toJSON() });
});
