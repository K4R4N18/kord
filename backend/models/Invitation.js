const mongoose = require('mongoose');
const { applySchemaOptions } = require('./schemaHelpers');

const invitationSchema = new mongoose.Schema(
  {
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      required: true,
      index: true,
    },
    invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    invitedUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    invitedEmail: { type: String, default: null, lowercase: true, trim: true },
    role: {
      type: String,
      enum: ['Admin', 'Moderator', 'Member'],
      default: 'Member',
    },
    token: { type: String, required: true, unique: true },
    type: { type: String, enum: ['direct', 'link'], default: 'direct' },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'rejected', 'revoked'],
      default: 'pending',
    },
    maxUses: { type: Number, default: 1 },
    uses: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

applySchemaOptions(invitationSchema, (ret) => {
  if (ret.teamId) ret.teamId = ret.teamId.toString();
  if (ret.invitedBy) ret.invitedBy = ret.invitedBy.toString();
  if (ret.invitedUserId) ret.invitedUserId = ret.invitedUserId.toString();
});

module.exports = mongoose.model('Invitation', invitationSchema);
