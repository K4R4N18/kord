const path = require('path');
const fs = require('fs');
const Attachment = require('../models/Attachment');
const Message = require('../models/Message');
const { isValidObjectId } = require('../models/schemaHelpers');
const { canAccessTarget } = require('../services/permissions');
const config = require('../config/env');
const asyncHandler = require('../utils/asyncHandler');
const { clampDurationMs, clampPeaks } = require('../utils/voice');

function isAudioFile(file) {
  return (file.mimetype || '').toLowerCase().startsWith('audio/');
}

exports.uploadFiles = asyncHandler(async (req, res) => {
  const files = req.files || (req.file ? [req.file] : []);
  if (!files.length) {
    return res.status(400).json({ error: 'No files were uploaded.' });
  }

  const wantsVoice = req.body?.kind === 'voice';
  if (wantsVoice && (files.length !== 1 || !isAudioFile(files[0]))) {
    files.forEach((file) => {
      if (file.path) fs.unlink(file.path, () => {});
    });
    return res.status(400).json({ error: 'A voice note must be a single audio file.' });
  }

  const durationMs = clampDurationMs(req.body?.durationMs);
  const peaks = clampPeaks(req.body?.peaks);

  const created = await Attachment.insertMany(
    files.map((file) => {
      const voice = wantsVoice && isAudioFile(file);
      return {
        filename: file.filename,
        originalName: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
        url: `/uploads/${file.filename}`,
        uploadedBy: req.user._id,
        kind: voice ? 'voice' : 'file',
        durationMs: voice ? durationMs : 0,
        peaks: voice ? peaks : [],
      };
    })
  );

  res.status(201).json({ files: created.map((doc) => doc.toJSON()) });
});

// The uploader always may read a file. Everyone else needs access to a message that links it.
async function canReadFile(userId, fileDoc) {
  if (fileDoc.uploadedBy.toString() === userId) return true;
  const msg = await Message.findOne({ 'attachments.url': fileDoc.url }).select(
    'targetType targetId'
  );
  if (!msg) return false;
  const access = await canAccessTarget(userId, msg.targetType, msg.targetId.toString());
  return access.ok;
}

exports.downloadFile = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ error: 'File not found.' });
  }
  const fileDoc = await Attachment.findById(req.params.id);
  if (!fileDoc) return res.status(404).json({ error: 'File not found.' });

  if (!(await canReadFile(req.user.id, fileDoc))) {
    return res.status(403).json({ error: 'You do not have access to this file.' });
  }

  const filePath = path.join(config.uploadDir, fileDoc.filename);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'File missing from storage.' });
  }

  res.download(filePath, fileDoc.originalName);
});
