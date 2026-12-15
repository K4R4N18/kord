const mongoose = require('mongoose');
const { applySchemaOptions } = require('./schemaHelpers');

const commitmentSchema = new mongoose.Schema(
  {
    targetType: {
      type: String,
      enum: ['dm', 'group', 'channel'],
      required: true,
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    messageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message',
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    assigneeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    dueAt: { type: Date, required: true },
    status: {
      type: String,
      enum: ['open', 'done', 'cancelled'],
      default: 'open',
      index: true,
    },
    completedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    completedAt: { type: Date, default: null },
    lastReminderAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Only one open commitment can point at one message. Closed ones stay as history.
commitmentSchema.index(
  { messageId: 1 },
  { unique: true, partialFilterExpression: { status: 'open' } }
);
commitmentSchema.index({ targetType: 1, targetId: 1, createdAt: -1 });
commitmentSchema.index({ assigneeId: 1, status: 1, dueAt: 1 });

applySchemaOptions(commitmentSchema, (ret) => {
  if (ret.targetId) ret.targetId = ret.targetId.toString();
  if (ret.messageId) ret.messageId = ret.messageId.toString();
  if (ret.assigneeId) ret.assigneeId = ret.assigneeId.toString();
  if (ret.createdBy) ret.createdBy = ret.createdBy.toString();
  if (ret.completedBy) ret.completedBy = ret.completedBy.toString();
});

module.exports = mongoose.model('Commitment', commitmentSchema);
