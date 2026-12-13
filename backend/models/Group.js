const mongoose = require('mongoose');
const { applySchemaOptions } = require('./schemaHelpers');

const groupSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, default: '', trim: true, maxlength: 280 },
    avatar: { type: String, default: '' },
    creatorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    admins: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true }],
    pinnedMessageIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Message' }],
    mutedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    unreadCounts: { type: Map, of: Number, default: {} },
  },
  { timestamps: true }
);

applySchemaOptions(groupSchema, (ret) => {
  if (ret.creatorId) ret.creatorId = ret.creatorId.toString();
  ret.admins = (ret.admins || []).map((id) => id.toString());
  ret.members = (ret.members || []).map((id) => id.toString());
  ret.pinnedMessageIds = (ret.pinnedMessageIds || []).map((id) => id.toString());
  ret.mutedBy = (ret.mutedBy || []).map((id) => id.toString());
  if (ret.unreadCounts instanceof Map) {
    ret.unreadCounts = Object.fromEntries(ret.unreadCounts);
  }
});

module.exports = mongoose.model('Group', groupSchema);
