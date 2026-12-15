const mongoose = require('mongoose');
const { applySchemaOptions } = require('./schemaHelpers');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    username: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 28,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 120,
    },
    passwordHash: { type: String, required: true },
    avatar: { type: String, default: '' },
    title: { type: String, default: 'Team Member', maxlength: 80 },
    bio: { type: String, default: '', maxlength: 280 },
    status: { type: String, enum: ['online', 'away', 'offline'], default: 'offline' },
    customStatus: { type: String, default: '', maxlength: 80 },
    lastSeen: { type: Date, default: Date.now },
    profileCompleted: { type: Boolean, default: false },
    theme: { type: String, enum: ['dark', 'light'], default: 'dark' },
    notificationsEnabled: { type: Boolean, default: true },
    e2eePublicKey: { type: mongoose.Schema.Types.Mixed, default: null },
    revokedSessions: { type: [String], default: [] },
    tokenVersion: { type: Number, default: 0 },
    // SHA-256 of the current password reset token. The raw token is only in the email.
    passwordResetHash: { type: String, default: '' },
    passwordResetExpires: { type: Date, default: null },
  },
  { timestamps: true }
);

applySchemaOptions(userSchema, (ret) => {
  delete ret.passwordHash;
  delete ret.revokedSessions;
  delete ret.tokenVersion;
  delete ret.passwordResetHash;
  delete ret.passwordResetExpires;
});

module.exports = mongoose.model('User', userSchema);
