const http = require('http');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoose = require('mongoose');
const { Server } = require('socket.io');

const config = require('./config/env');
const storage = require('./services/storage');
const { connectDB } = require('./config/db');
const { apiLimiter } = require('./middleware/rateLimiter');
const { authenticateSocket } = require('./middleware/auth');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const initSockets = require('./sockets/socketHandler');

// Routes
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const conversationRoutes = require('./routes/conversationRoutes');
const messageRoutes = require('./routes/messageRoutes');
const groupRoutes = require('./routes/groupRoutes');
const teamRoutes = require('./routes/teamRoutes');
const invitationRoutes = require('./routes/invitationRoutes');
const channelRoutes = require('./routes/channelRoutes');
const fileRoutes = require('./routes/fileRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const callRoutes = require('./routes/callRoutes');
const voiceRoutes = require('./routes/voiceRoutes');
const commitmentRoutes = require('./routes/commitmentRoutes');
const { startCommitmentReminderTimer } = require('./services/commitmentReminder');

const app = express();
const server = http.createServer(app);

// Behind a reverse proxy (Render, Railway, nginx) the client IP arrives in
// X-Forwarded-For, so rate limiting must trust exactly one proxy hop.
if (config.nodeEnv === 'production') {
  app.set('trust proxy', 1);
}

const io = new Server(server, {
  cors: {
    origin: config.clientUrl,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    credentials: true,
  },
});

io.use(authenticateSocket);
initSockets(io);

// Security & Parsing Middleware
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: config.clientUrl,
    credentials: true,
  })
);
app.use(express.json({ limit: '4mb' }));
app.use(express.urlencoded({ extended: true, limit: '4mb' }));
app.use('/api', apiLimiter);

// Serve uploaded attachments.
// Files stay public because <img>/<audio> cannot send an Authorization header, but every
// response is pinned to its declared type and sandboxed so nothing can run as a document.
const INLINE_UPLOAD_TYPES = /^(image\/(png|jpeg|gif|webp)|audio\/|video\/)/;
app.use('/uploads', (req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  next();
});

if (storage.isRemote()) {
  app.get('/uploads/:filename', async (req, res, next) => {
    const { filename } = req.params;
    if (!storage.isValidFilename(filename)) {
      return res.status(404).json({ error: 'File not found.' });
    }

    try {
      const object = await storage.getObject(filename, req.headers.range);
      if (object?.Body) {
        const type = String(object.ContentType || 'application/octet-stream');
        res.setHeader('Content-Type', type);
        res.setHeader('Accept-Ranges', object.AcceptRanges || 'bytes');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        if (object.ETag) res.setHeader('ETag', object.ETag);
        if (object.ContentLength != null) {
          res.setHeader('Content-Length', String(object.ContentLength));
        }
        if (object.ContentRange) res.setHeader('Content-Range', object.ContentRange);
        if (!INLINE_UPLOAD_TYPES.test(type)) {
          res.setHeader('Content-Disposition', 'attachment');
        }
        res.status(object.$metadata?.httpStatusCode === 206 ? 206 : 200);
        object.Body.on('error', () => res.destroy());
        object.Body.pipe(res);
        return undefined;
      }
    } catch (err) {
      if (storage.isRangeError(err)) return res.status(416).end();
      if (!storage.isNotFoundError(err)) return next(err);
    }

    // Files uploaded before S3 was enabled may still exist on the local disk.
    const localFile = storage.localPath(filename);
    if (fs.existsSync(localFile)) return res.sendFile(localFile);
    return res.status(404).json({ error: 'File not found.' });
  });
} else {
  app.use(
    '/uploads',
    express.static(config.uploadDir, {
      dotfiles: 'deny',
      index: false,
      setHeaders: (res) => {
        const type = String(res.getHeader('Content-Type') || '');
        if (!INLINE_UPLOAD_TYPES.test(type)) {
          res.setHeader('Content-Disposition', 'attachment');
        }
      },
    })
  );
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'kord-backend',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    environment: config.nodeEnv,
    httpsReady: config.httpsEnabled,
    storage: config.storageProvider,
    timestamp: new Date().toISOString(),
  });
});

// Mount APIs
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/groups', groupRoutes);
app.use('/api/teams', teamRoutes);
app.use('/api/invitations', invitationRoutes);
app.use('/api/channels', channelRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/calls', callRoutes);
app.use('/api/voice', voiceRoutes);
app.use('/api/commitments', commitmentRoutes);

// Serve the built React app from the same origin in production, so one service
// hosts the API and the UI. Unknown non-API paths fall back to index.html for
// client-side routes such as /app/voice.
if (config.nodeEnv === 'production') {
  const path = require('path');
  const clientDist = path.resolve(__dirname, '..', 'frontend', 'dist');
  const clientIndex = path.join(clientDist, 'index.html');

  if (fs.existsSync(clientIndex)) {
    app.use(express.static(clientDist, { index: false, maxAge: '1h' }));
    app.get(/^\/(?!api|uploads|socket\.io).*/, (_req, res) => {
      res.sendFile(clientIndex);
    });
  } else {
    console.warn('[Startup] frontend/dist not found - run "npm run build" in frontend/');
  }
}

app.use(notFoundHandler);
app.use(errorHandler);

async function startServer(port = config.port) {
  await connectDB();
  return new Promise((resolve) => {
    server.listen(port, () => {
      console.log(`Kord backend running on http://localhost:${port}`);
      console.log(
        `File storage: ${
          config.storageProvider === 's3' ? `s3 (${config.s3.bucket})` : 'local disk'
        }`
      );
      startCommitmentReminderTimer();
      resolve(server);
    });
  });
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('[Startup Error] Could not connect to MongoDB:', err.message);
    if (/EBADNAME|ENOTFOUND|ESERVFAIL|ETIMEOUT/i.test(err.message || '')) {
      console.error(
        '[Startup Error] The MONGO_URI host cannot be looked up. Copy the full value from ' +
          'MongoDB Atlas (Connect > Drivers) or from backend/.env. Also add the host to ' +
          'Atlas Network Access (0.0.0.0/0 for Render).'
      );
    }
    process.exit(1);
  });
}

module.exports = { app, server, io, startServer, connectDB };
