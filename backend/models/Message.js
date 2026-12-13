const mongoose = require('mongoose');
const { applySchemaOptions } = require('./schemaHelpers');

const reactionSchema = new mongoose.Schema(
  {
    emoji: { type: String, required: true },
    userIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    targetType: {
      type: String,
      enum: ['dm', 'group', 'channel'],
      required: true,
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    content: { type: String, default: '', maxlength: 5000 },
    attachments: { type: [mongoose.Schema.Types.Mixed], default: [] },
    replyToId: { type: mongoose.Schema.Types.ObjectId, ref: 'Message', default: null },
    reactions: { type: [reactionSchema], default: [] },
    readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    deliveredTo: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    editedAt: { type: Date, default: null },
    deleted: { type: Boolean, default: false },
    encrypted: { type: Boolean, default: false },
    ciphertext: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);

messageSchema.index({ targetType: 1, targetId: 1, createdAt: 1 });

applySchemaOptions(messageSchema, (ret) => {
  if (ret.targetId) ret.targetId = ret.targetId.toString();
  if (ret.senderId) ret.senderId = ret.senderId.toString();
  if (ret.replyToId) ret.replyToId = ret.replyToId.toString();
  ret.readBy = (ret.readBy || []).map((id) => id.toString());
  ret.deliveredTo = (ret.deliveredTo || []).map((id) => id.toString());
  ret.reactions = (ret.reactions || []).map((r) => ({
    emoji: r.emoji,
    userIds: (r.userIds || []).map((id) => id.toString()),
  }));
});

module.exports = mongoose.model('Message', messageSchema);
