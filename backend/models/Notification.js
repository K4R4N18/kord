const mongoose = require('mongoose');
const { applySchemaOptions } = require('./schemaHelpers');

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: [
        'message',
        'group',
        'mention',
        'team',
        'team_invite',
        'invite_accepted',
        'call_missed',
        'announcement',
        'commitment',
      ],
      required: true,
    },
    title: { type: String, required: true },
    body: { type: String, default: '' },
    link: { type: String, default: '' },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);

notificationSchema.index({ userId: 1, createdAt: -1 });

applySchemaOptions(notificationSchema, (ret) => {
  if (ret.userId) ret.userId = ret.userId.toString();
  if (ret.actorId) ret.actorId = ret.actorId.toString();
});

module.exports = mongoose.model('Notification', notificationSchema);
