const Commitment = require('../models/Commitment');
const { emitToRoom, emitToUser } = require('./realtime');
const {
  hydrateCommitments,
  buildCommitmentLink,
  createCommitmentNotification,
} = require('./commitmentService');

const REMINDER_INTERVAL_MS = 60 * 1000;

// One overdue reminder per deadline. Editing dueAt clears lastReminderAt.
function needsReminderFilter(now) {
  return {
    status: 'open',
    dueAt: { $lte: now },
    $or: [
      { lastReminderAt: null },
      { $expr: { $lt: ['$lastReminderAt', '$dueAt'] } },
    ],
  };
}

/**
 * Find open commitments past their deadline, claim each one atomically, then notify
 * the owner and the chat room. Safe to call from a timer or from tests.
 */
async function checkOverdueCommitments(now = new Date()) {
  const due = await Commitment.find(needsReminderFilter(now));
  let reminded = 0;

  for (const doc of due) {
    // The atomic claim stops two timer runs from reminding the same deadline twice.
    const claimed = await Commitment.findOneAndUpdate(
      { ...needsReminderFilter(now), _id: doc._id },
      { $set: { lastReminderAt: now } },
      { new: true }
    );
    if (!claimed) continue;

    reminded += 1;
    const [hydrated] = await hydrateCommitments([claimed]);
    const link = await buildCommitmentLink(hydrated);

    await createCommitmentNotification({
      userId: claimed.assigneeId.toString(),
      title: `Commitment overdue: ${hydrated.title}`,
      body: 'The deadline has passed. Mark it done or agree a new date.',
      link,
      actorId: claimed.createdBy,
    });

    const room = `${claimed.targetType}:${claimed.targetId.toString()}`;
    const assigneeId = claimed.assigneeId.toString();
    emitToRoom(room, 'commitment:overdue', { commitment: hydrated });
    emitToUser(assigneeId, 'commitment:overdue', { commitment: hydrated });
  }

  return reminded;
}

let reminderTimer = null;

function startCommitmentReminderTimer(intervalMs = REMINDER_INTERVAL_MS) {
  if (reminderTimer) return reminderTimer;

  const run = () => {
    checkOverdueCommitments().catch((err) => {
      console.error('[Commitments] Reminder check failed:', err.message);
    });
  };

  run();
  reminderTimer = setInterval(run, intervalMs);
  // Do not keep a short-lived process alive just for the reminder timer.
  if (typeof reminderTimer.unref === 'function') reminderTimer.unref();
  return reminderTimer;
}

module.exports = {
  checkOverdueCommitments,
  startCommitmentReminderTimer,
};
