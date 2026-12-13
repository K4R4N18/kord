const mongoose = require('mongoose');
const { applySchemaOptions } = require('./schemaHelpers');

const conversationSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['dm'], default: 'dm' },
    participants: [
      { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    ],
    pinnedMessageIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Message' }],
    unreadCounts: { type: Map, of: Number, default: {} },
    e2eeEnabled: { type: Boolean, default: false },
  },
  { timestamps: true }
);

applySchemaOptions(conversationSchema, (ret) => {
  ret.participants = (ret.participants || []).map((p) => p.toString());
  ret.pinnedMessageIds = (ret.pinnedMessageIds || []).map((id) => id.toString());
  if (ret.unreadCounts instanceof Map) {
    ret.unreadCounts = Object.fromEntries(ret.unreadCounts);
  }
});

module.exports = mongoose.model('Conversation', conversationSchema);
