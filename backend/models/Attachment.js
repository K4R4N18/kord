const mongoose = require('mongoose');
const { applySchemaOptions } = require('./schemaHelpers');

const attachmentSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true },
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    url: { type: String, required: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // 'voice' marks a recorded voice note; 'file' keeps the original upload behaviour.
    kind: { type: String, enum: ['file', 'voice'], default: 'file' },
    durationMs: { type: Number, default: 0, min: 0 },
    peaks: { type: [Number], default: [] },
  },
  { timestamps: true }
);

applySchemaOptions(attachmentSchema, (ret) => {
  if (ret.uploadedBy) ret.uploadedBy = ret.uploadedBy.toString();
});

module.exports = mongoose.model('Attachment', attachmentSchema);
