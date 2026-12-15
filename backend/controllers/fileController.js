const fs = require('fs');
const fsp = require('fs/promises');
const Attachment = require('../models/Attachment');
const Message = require('../models/Message');
const { isValidObjectId } = require('../models/schemaHelpers');
const { canAccessTarget } = require('../services/permissions');
const storage = require('../services/storage');
const asyncHandler = require('../utils/asyncHandler');
const { clampDurationMs, clampPeaks } = require('../utils/voice');

function isAudioFile(file) {
  return (file.mimetype || '').toLowerCase().startsWith('audio/');
}

function removeTempFiles(files) {
  files.forEach((file) => {
    if (file.path) fs.unlink(file.path, () => {});
  });
}

exports.uploadFiles = asyncHandler(async (req, res) => {
  const files = req.files || (req.file ? [req.file] : []);
  if (!files.length) {
    return res.status(400).json({ error: 'No files were uploaded.' });
  }

  const wantsVoice = req.body?.kind === 'voice';
  if (wantsVoice && (files.length !== 1 || !isAudioFile(files[0]))) {
    removeTempFiles(files);
    return res.status(400).json({ error: 'A voice note must be a single audio file.' });
  }

  const durationMs = clampDurationMs(req.body?.durationMs);
  const peaks = clampPeaks(req.body?.peaks);

  const uploaded = [];
  try {
    for (const file of files) {
      await storage.putFile(file.path, file.filename, {
        mimeType: file.mimetype,
        size: file.size,
      });
      uploaded.push(file.filename);
      if (storage.isRemote() && file.path) {
        await fsp.unlink(file.path).catch(() => {});
      }
    }

    const created = await Attachment.insertMany(
      files.map((file) => {
        const voice = wantsVoice;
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

    return res.status(201).json({ files: created.map((doc) => doc.toJSON()) });
  } catch (err) {
    removeTempFiles(files);
    await Promise.all(uploaded.map((name) => storage.deleteFile(name).catch(() => {})));
    throw err;
  }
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

  if (storage.isRemote()) {
    try {
      const object = await storage.getObject(fileDoc.filename, req.headers.range);
      if (object?.Body) {
        res.attachment(fileDoc.originalName);
        res.setHeader('Content-Type', fileDoc.mimeType || object.ContentType || 'application/octet-stream');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Accept-Ranges', object.AcceptRanges || 'bytes');
        if (object.ContentLength != null) {
          res.setHeader('Content-Length', String(object.ContentLength));
        }
        if (object.ContentRange) res.setHeader('Content-Range', object.ContentRange);
        res.status(object.$metadata?.httpStatusCode === 206 ? 206 : 200);
        object.Body.on('error', () => res.destroy());
        object.Body.pipe(res);
        return undefined;
      }
    } catch (err) {
      if (storage.isRangeError(err)) {
        return res.status(416).end();
      }
      if (!storage.isNotFoundError(err)) throw err;
    }
  }

  // Files uploaded before S3 was enabled may still exist on the local disk.
  const filePath = storage.localPath(fileDoc.filename);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'File missing from storage.' });
  }

  return res.download(filePath, fileDoc.originalName);
});
