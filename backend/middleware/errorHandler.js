const multer = require('multer');
const mongoose = require('mongoose');
const config = require('../config/env');

function notFoundHandler(req, res) {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

function errorHandler(err, _req, res, _next) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      const maxMb = Math.round(config.maxFileSizeBytes / (1024 * 1024));
      return res.status(400).json({ error: `File exceeds the ${maxMb} MB upload size limit.` });
    }
    return res.status(400).json({ error: err.field || err.message || 'Invalid file upload.' });
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const firstMsg = Object.values(err.errors || {})[0]?.message || 'Validation error.';
    return res.status(400).json({ error: firstMsg });
  }

  if (err instanceof mongoose.Error.CastError) {
    return res.status(400).json({ error: 'Invalid resource identifier.' });
  }

  if (err && err.code === 11000) {
    const fields = Object.keys(err.keyPattern || err.keyValue || {});
    const label = fields.length ? fields.join(', ') : 'value';
    return res.status(409).json({ error: `Duplicate ${label} already exists.` });
  }

  const status = err.status || err.statusCode || 500;
  const message = status >= 500 ? 'Internal server error' : err.message || 'Request failed';
  if (status >= 500) {
    console.error('[Server Error]', err);
  }
  res.status(status).json({ error: message });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
