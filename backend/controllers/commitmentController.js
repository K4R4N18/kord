const Commitment = require('../models/Commitment');
const Message = require('../models/Message');
const User = require('../models/User');
const { isValidObjectId } = require('../models/schemaHelpers');
const { sanitizeString } = require('../utils/sanitize');
const { canAccessTarget } = require('../services/permissions');
const { emitToRoom } = require('../services/realtime');
const asyncHandler = require('../utils/asyncHandler');
const {
  TARGET_TYPES,
  STATUSES,
  hydrateCommitments,
  hydrateCommitment,
  formatDueForNotification,
  buildCommitmentLink,
  createCommitmentNotification,
} = require('../services/commitmentService');

const MAX_TITLE_LENGTH = 140;

function parseDueAt(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

function targetRoom(targetType, targetId) {
  return `${targetType}:${targetId.toString()}`;
}

// The assignee must be able to see the conversation the commitment belongs to.
async function findEligibleAssignee(assigneeId, targetType, targetId) {
  if (!isValidObjectId(assigneeId)) return null;
  const assignee = await User.findById(assigneeId).select('_id name username avatar');
  if (!assignee) return null;
  const access = await canAccessTarget(assigneeId, targetType, targetId);
  return access.ok ? assignee : null;
}

exports.createCommitment = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Message not found.' });
  }
  const msg = await Message.findById(req.params.id);
  if (!msg) return res.status(404).json({ error: 'Message not found.' });
  if (msg.deleted) {
    return res.status(400).json({ error: 'Deleted messages cannot become commitments.' });
  }

  const targetId = msg.targetId.toString();
  const access = await canAccessTarget(req.user.id, msg.targetType, targetId);
  if (!access.ok) return res.status(access.status).json({ error: access.error });

  let title = sanitizeString(req.body.title || '', MAX_TITLE_LENGTH);
  if (msg.encrypted) {
    // The server cannot read the ciphertext, so a readable title must come from the client.
    if (!title) {
      return res
        .status(400)
        .json({ error: 'Encrypted messages need a short title for the commitment.' });
    }
  } else if (!title) {
    title = sanitizeString(msg.content || '', MAX_TITLE_LENGTH);
  }
  if (!title) {
    return res.status(400).json({ error: 'Title is required for a message without text.' });
  }

  const dueAt = parseDueAt(req.body.dueAt);
  if (!dueAt) return res.status(400).json({ error: 'A valid due date is required.' });

  const assignee = await findEligibleAssignee(req.body.assigneeId, msg.targetType, targetId);
  if (!assignee) {
    return res.status(400).json({ error: 'Assignee must be a member of this conversation.' });
  }

  let commitment;
  try {
    commitment = await Commitment.create({
      targetType: msg.targetType,
      targetId: msg.targetId,
      messageId: msg._id,
      title,
      assigneeId: assignee._id,
      createdBy: req.user._id,
      dueAt,
      status: 'open',
    });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ error: 'This message already has an open commitment.' });
    }
    throw err;
  }

  const hydrated = await hydrateCommitment(commitment);
  emitToRoom(targetRoom(msg.targetType, targetId), 'commitment:created', {
    commitment: hydrated,
  });

  const selfAssigned = assignee.id === req.user.id;
  const link = await buildCommitmentLink(hydrated);
  await createCommitmentNotification({
    userId: assignee.id,
    title: selfAssigned
      ? `You committed to: ${title}`
      : `${req.user.name} asked you to: ${title}`,
    body: `Due ${formatDueForNotification(dueAt)} UTC`,
    link,
    actorId: req.user._id,
  });

  res.status(201).json({ commitment: hydrated });
});

exports.listCommitments = asyncHandler(async (req, res) => {
  const targetType = req.query.targetType;
  const targetId = req.query.targetId;
  if (!TARGET_TYPES.includes(targetType)) {
    return res.status(400).json({ error: 'A valid targetType is required.' });
  }
  if (!isValidObjectId(targetId)) {
    return res.status(400).json({ error: 'A valid targetId is required.' });
  }

  const access = await canAccessTarget(req.user.id, targetType, targetId);
  if (!access.ok) return res.status(access.status).json({ error: access.error });

  const filter = { targetType, targetId };
  if (STATUSES.includes(req.query.status)) filter.status = req.query.status;

  const docs = await Commitment.find(filter).sort({ createdAt: -1 });
  const commitments = await hydrateCommitments(docs);
  res.json({ commitments });
});

exports.listMyCommitments = asyncHandler(async (req, res) => {
  const filter = { assigneeId: req.user._id };
  if (STATUSES.includes(req.query.status)) filter.status = req.query.status;

  const docs = await Commitment.find(filter).sort({ dueAt: 1 });
  const commitments = await hydrateCommitments(docs);
  res.json({ commitments });
});

exports.updateCommitment = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'Commitment not found.' });
  }
  const commitment = await Commitment.findById(req.params.id);
  if (!commitment) return res.status(404).json({ error: 'Commitment not found.' });

  const targetId = commitment.targetId.toString();
  const access = await canAccessTarget(req.user.id, commitment.targetType, targetId);
  if (!access.ok) return res.status(access.status).json({ error: access.error });

  const isCreator = commitment.createdBy.toString() === req.user.id;
  const isAssignee = commitment.assigneeId.toString() === req.user.id;
  const room = targetRoom(commitment.targetType, targetId);

  // Close: creator or assignee can mark it done or cancelled.
  if (req.body.status !== undefined) {
    const status = req.body.status;
    if (!['done', 'cancelled'].includes(status)) {
      return res.status(400).json({ error: 'Status can only be set to done or cancelled.' });
    }
    if (!isCreator && !isAssignee) {
      return res
        .status(403)
        .json({ error: 'Only the creator or the assignee can close this commitment.' });
    }
    if (commitment.status !== 'open') {
      return res.status(400).json({ error: 'This commitment is already closed.' });
    }

    commitment.status = status;
    commitment.completedBy = req.user._id;
    commitment.completedAt = new Date();
    await commitment.save();

    const hydrated = await hydrateCommitment(commitment);
    emitToRoom(room, status === 'done' ? 'commitment:completed' : 'commitment:cancelled', {
      commitment: hydrated,
    });
    return res.json({ commitment: hydrated });
  }

  // Everything else is an edit, and only the creator can make it.
  if (!isCreator) {
    return res.status(403).json({ error: 'Only the creator can edit this commitment.' });
  }
  if (commitment.status !== 'open') {
    return res.status(400).json({ error: 'Closed commitments cannot be edited.' });
  }

  let changed = false;
  let newDueAt = null;
  let newAssignee = null;

  if (req.body.title !== undefined) {
    const title = sanitizeString(req.body.title, MAX_TITLE_LENGTH);
    if (!title) return res.status(400).json({ error: 'Title cannot be empty.' });
    commitment.title = title;
    changed = true;
  }

  if (req.body.dueAt !== undefined) {
    const dueAt = parseDueAt(req.body.dueAt);
    if (!dueAt) return res.status(400).json({ error: 'A valid due date is required.' });
    commitment.dueAt = dueAt;
    // A new deadline gets a fresh reminder when it passes.
    commitment.lastReminderAt = null;
    newDueAt = dueAt;
    changed = true;
  }

  if (req.body.assigneeId !== undefined) {
    if (req.body.assigneeId.toString() !== commitment.assigneeId.toString()) {
      const assignee = await findEligibleAssignee(
        req.body.assigneeId,
        commitment.targetType,
        targetId
      );
      if (!assignee) {
        return res
          .status(400)
          .json({ error: 'Assignee must be a member of this conversation.' });
      }
      commitment.assigneeId = assignee._id;
      commitment.lastReminderAt = null;
      newAssignee = assignee;
      changed = true;
    }
  }

  if (!changed) {
    return res.status(400).json({ error: 'No changes provided.' });
  }

  await commitment.save();
  const hydrated = await hydrateCommitment(commitment);
  emitToRoom(room, 'commitment:updated', { commitment: hydrated });

  if (newAssignee && newAssignee.id !== req.user.id) {
    const link = await buildCommitmentLink(hydrated);
    await createCommitmentNotification({
      userId: newAssignee.id,
      title: `${req.user.name} asked you to: ${hydrated.title}`,
      body: `Due ${formatDueForNotification(newDueAt || commitment.dueAt)} UTC`,
      link,
      actorId: req.user._id,
    });
  }

  res.json({ commitment: hydrated });
});
