const mongoose = require('mongoose');
const { applySchemaOptions } = require('./schemaHelpers');

const channelSchema = new mongoose.Schema(
  {
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, lowercase: true, maxlength: 40 },
    type: { type: String, enum: ['text', 'voice'], default: 'text' },
    description: { type: String, default: '', trim: true, maxlength: 240 },
    permissions: {
      writeRoles: {
        type: [String],
        default: ['Owner', 'Admin', 'Moderator', 'Member'],
      },
    },
    pinnedMessageIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Message' }],
    activeVoiceMembers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);

applySchemaOptions(channelSchema, (ret) => {
  if (ret.teamId) ret.teamId = ret.teamId.toString();
  ret.pinnedMessageIds = (ret.pinnedMessageIds || []).map((id) => id.toString());
  ret.activeVoiceMembers = (ret.activeVoiceMembers || []).map((id) => id.toString());
});

module.exports = mongoose.model('Channel', channelSchema);
