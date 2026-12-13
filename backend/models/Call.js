const mongoose = require('mongoose');
const { applySchemaOptions } = require('./schemaHelpers');

const callSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['audio', 'video'], default: 'audio' },
    scope: { type: String, enum: ['dm', 'group', 'channel'], default: 'dm' },
    targetId: { type: mongoose.Schema.Types.ObjectId, required: true },
    initiatorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    participants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    status: {
      type: String,
      enum: ['ringing', 'active', 'ended', 'rejected', 'missed'],
      default: 'ringing',
    },
    startedAt: { type: Date, default: Date.now },
    endedAt: { type: Date, default: null },
    durationSeconds: { type: Number, default: 0 },
  },
  { timestamps: true }
);

applySchemaOptions(callSchema, (ret) => {
  if (ret.targetId) ret.targetId = ret.targetId.toString();
  if (ret.initiatorId) ret.initiatorId = ret.initiatorId.toString();
  ret.participants = (ret.participants || []).map((id) => id.toString());
});

module.exports = mongoose.model('Call', callSchema);
