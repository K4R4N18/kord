const mongoose = require('mongoose');
const { applySchemaOptions } = require('./schemaHelpers');

const teamMemberSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: {
      type: String,
      enum: ['Owner', 'Admin', 'Moderator', 'Member'],
      default: 'Member',
    },
    joinedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const teamSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, default: '', trim: true, maxlength: 280 },
    avatar: { type: String, default: '' },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    members: { type: [teamMemberSchema], default: [] },
  },
  { timestamps: true }
);

teamSchema.index({ 'members.userId': 1 });

applySchemaOptions(teamSchema, (ret) => {
  if (ret.ownerId) ret.ownerId = ret.ownerId.toString();
  ret.members = (ret.members || []).map((m) => ({
    ...m,
    userId: m.userId ? m.userId.toString() : m.userId,
  }));
});

module.exports = mongoose.model('Team', teamSchema);
