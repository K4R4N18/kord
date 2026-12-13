const User = require('../models/User');
const Conversation = require('../models/Conversation');
const Group = require('../models/Group');
const Team = require('../models/Team');
const Channel = require('../models/Channel');
const Message = require('../models/Message');
const Call = require('../models/Call');
const { isValidObjectId } = require('../models/schemaHelpers');
const { canAccessTarget } = require('../services/permissions');
const {
  setIO,
  registerUserSocket,
  unregisterUserSocket,
  emitToUser,
} = require('../services/realtime');

// Ephemeral live voice room connections & active call signaling state
const voiceRooms = new Map(); // channelId -> Map<userId, { userId, user, muted, speaking, socketId }>
const activeCalls = new Map(); // callId -> { id, dbCallId, type, scope, targetId, initiatorId, participants, invitedIds, startedAt }
const voiceTeamIds = new Map(); // channelId -> teamId, so live voice events skip a channel read

function serializeVoiceMembers(channelId) {
  const room = voiceRooms.get(channelId);
  if (!room) return [];
  return Array.from(room.values());
}

function broadcastVoiceParticipants(io, channelId) {
  const teamId = voiceTeamIds.get(channelId);
  if (!teamId) return;
  io.to(`team:${teamId}`).emit('voice:participants', {
    channelId,
    teamId,
    members: serializeVoiceMembers(channelId),
  });
}

async function resolveVoiceTeamId(channelId) {
  const cached = voiceTeamIds.get(channelId);
  if (cached) return cached;
  if (!isValidObjectId(channelId)) return null;
  const channel = await Channel.findById(channelId).select('teamId');
  if (!channel) return null;
  const teamId = channel.teamId.toString();
  voiceTeamIds.set(channelId, teamId);
  return teamId;
}

// Mute, speaking and hand all change one member field and re-broadcast the room.
async function updateVoiceMember(io, channelId, uid, patch) {
  const room = voiceRooms.get(channelId);
  if (!room || !room.has(uid)) return;
  Object.assign(room.get(uid), patch);
  if (await resolveVoiceTeamId(channelId)) broadcastVoiceParticipants(io, channelId);
}

function initSockets(io) {
  setIO(io);

  // Voice membership lives in memory, so clear last-run leftovers in the database.
  Channel.updateMany({}, { $set: { activeVoiceMembers: [] } }).catch(() => {});

  io.on('connection', async (socket) => {
    const user = socket.user;
    if (!user) return socket.disconnect(true);
    const uid = user.id;

    socket.join('global');
    socket.join(`user:${uid}`);
    registerUserSocket(uid, socket.id);

    // Join the user's rooms in the background: a client may send its first event
    // the moment it connects, so no handler may wait for these database reads.
    (async () => {
      const [convs, groups, teams] = await Promise.all([
        Conversation.find({ participants: user._id }).select('_id'),
        Group.find({ members: user._id }).select('_id'),
        Team.find({ 'members.userId': user._id }).select('_id'),
      ]);
      convs.forEach((c) => socket.join(`dm:${c.id}`));
      groups.forEach((g) => socket.join(`group:${g.id}`));
      teams.forEach((t) => socket.join(`team:${t.id}`));

      // Skip the presence write when the socket is already gone, and keep an explicit "away".
      if (socket.connected) {
        const current = await User.findById(uid).select('status');
        if (!current || current.status !== 'away') {
          await User.findByIdAndUpdate(uid, { status: 'online', lastSeen: new Date() });
        }
      }

      if (socket.connected) {
        io.to('global').emit('user:online', {
          userId: uid,
          status: 'online',
          lastSeen: new Date().toISOString(),
        });
      }
    })().catch((err) => console.error('[Socket Init Error]', err.message));

    // Async listeners must never leave an unhandled rejection behind.
    const safe = (event, handler) => {
      socket.on(event, (...args) => {
        Promise.resolve(handler(...args)).catch((err) => {
          socket.emit('error:event', { error: err.message });
        });
      });
    };

    socket.on('channel:join', async (payload = {}, ack) => {
      const { targetType = 'channel', targetId, mode = 'text' } = payload;
      try {
        const access = await canAccessTarget(uid, targetType, targetId);
        if (!access.ok) {
          return socket.emit('error:event', { error: access.error });
        }

        const roomKey = `${targetType}:${targetId}`;
        socket.join(roomKey);

        if (targetType === 'channel' && mode === 'voice') {
          // canAccessTarget already loaded the channel and its team: no second read.
          const channel = access.entity;
          if (!channel || channel.type !== 'voice') return;

          // A user sits in one voice room at a time.
          for (const [otherChannelId, otherRoom] of voiceRooms.entries()) {
            if (otherChannelId !== targetId && otherRoom.has(uid)) {
              await leaveVoiceRoom(io, socket, otherChannelId, uid);
            }
          }

          if (!voiceRooms.has(targetId)) {
            voiceRooms.set(targetId, new Map());
          }
          const room = voiceRooms.get(targetId);
          const freshUser = await User.findById(uid);
          room.set(uid, {
            userId: uid,
            user: freshUser ? freshUser.toJSON() : user.toJSON(),
            muted: false,
            speaking: false,
            handRaisedAt: null,
            socketId: socket.id,
          });

          channel.activeVoiceMembers = Array.from(room.keys());
          await channel.save();

          voiceTeamIds.set(targetId, channel.teamId.toString());
          broadcastVoiceParticipants(io, targetId);
          socket.to(roomKey).emit('voice:peer-joined', {
            channelId: targetId,
            userId: uid,
            user: freshUser ? freshUser.toJSON() : user.toJSON(),
          });
        }
        if (typeof ack === 'function') ack({ ok: true });
      } catch (err) {
        if (typeof ack === 'function') ack({ error: err.message });
        socket.emit('error:event', { error: err.message });
      }
    });

    safe('channel:leave', async ({ targetType = 'channel', targetId, mode = 'text' } = {}) => {
      const roomKey = `${targetType}:${targetId}`;
      if (mode === 'voice' && targetType === 'channel') {
        await leaveVoiceRoom(io, socket, targetId, uid);
      } else {
        socket.leave(roomKey);
      }
    });

    safe('voice:mute', ({ channelId, muted } = {}) =>
      updateVoiceMember(io, channelId, uid, { muted: Boolean(muted) })
    );

    safe('voice:speaking', ({ channelId, speaking } = {}) =>
      updateVoiceMember(io, channelId, uid, { speaking: Boolean(speaking) })
    );

    safe('voice:hand', ({ channelId, raised } = {}) =>
      updateVoiceMember(io, channelId, uid, { handRaisedAt: raised ? Date.now() : null })
    );

    socket.on('message:read', async ({ targetType, targetId, messageIds = [] } = {}) => {
      try {
        const access = await canAccessTarget(uid, targetType, targetId);
        if (!access.ok) return;

        const requestedIds = Array.isArray(messageIds) ? messageIds : [];
        const validMsgIds = requestedIds.filter((id) => isValidObjectId(id));
        // A list of ids that are all invalid must not fall back to "mark the whole thread read".
        if (requestedIds.length && !validMsgIds.length) return;

        const filter = { targetType, targetId };
        if (validMsgIds.length) filter._id = { $in: validMsgIds };

        await Message.updateMany(filter, {
          $addToSet: { readBy: user._id, deliveredTo: user._id },
        });

        if (targetType === 'dm' || targetType === 'group') {
          access.entity.unreadCounts.set(uid, 0);
          await access.entity.save();
        }

        io.to(`${targetType}:${targetId}`).emit('message:read', {
          targetType,
          targetId,
          userId: uid,
          messageIds,
        });
      } catch {
        // ignore
      }
    });

    safe('typing:start', async ({ targetType, targetId } = {}) => {
      const access = await canAccessTarget(uid, targetType, targetId);
      if (!access.ok) return;
      socket.to(`${targetType}:${targetId}`).emit('typing:start', {
        targetType,
        targetId,
        userId: uid,
        userName: user.name,
      });
    });

    safe('typing:stop', async ({ targetType, targetId } = {}) => {
      const access = await canAccessTarget(uid, targetType, targetId);
      if (!access.ok) return;
      socket.to(`${targetType}:${targetId}`).emit('typing:stop', {
        targetType,
        targetId,
        userId: uid,
      });
    });

    // ---- WebRTC Calling Signaling ----
    socket.on(
      'call:initiate',
      async ({ callId, type = 'video', scope = 'dm', targetId, participantIds = [] } = {}) => {
        try {
          const access = await canAccessTarget(uid, scope, targetId);
          if (!access.ok) {
            return socket.emit('error:event', { error: access.error });
          }

          // Only people who belong to the target may be invited.
          const targetMemberIds = new Set();
          if (scope === 'dm') {
            (access.entity.participants || []).forEach((p) => targetMemberIds.add(p.toString()));
          } else if (scope === 'group') {
            (access.entity.members || []).forEach((m) => targetMemberIds.add(m.toString()));
          } else if (access.team) {
            (access.team.members || []).forEach((m) =>
              targetMemberIds.add(m.userId.toString())
            );
          }

          const requested = Array.isArray(participantIds) ? participantIds : [];
          const invitedIds = Array.from(new Set(requested)).filter(
            (id) => id !== uid && isValidObjectId(id) && targetMemberIds.has(id)
          );

          const callRecord = await Call.create({
            type: type === 'video' ? 'video' : 'audio',
            scope,
            targetId,
            initiatorId: user._id,
            participants: [user._id, ...invitedIds],
            status: 'ringing',
            startedAt: new Date(),
          });

          const id =
            typeof callId === 'string' && /^[A-Za-z0-9_-]{6,80}$/.test(callId)
              ? callId
              : callRecord.id;
          const session = {
            id,
            dbCallId: callRecord._id,
            type,
            scope,
            targetId,
            initiatorId: uid,
            participants: new Set([uid]),
            invitedIds,
            startedAt: Date.now(),
          };
          activeCalls.set(id, session);

          const callerProfile = user.toJSON();
          invitedIds.forEach((pid) => {
            emitToUser(pid, 'call:incoming', {
              callId: id,
              type,
              scope,
              targetId,
              caller: callerProfile,
              participants: [uid, ...invitedIds],
            });
          });

        } catch (err) {
          socket.emit('error:event', { error: err.message });
        }
      }
    );

    socket.on('call:accepted', async ({ callId } = {}) => {
      const session = activeCalls.get(callId);
      if (!session) return;
      if (session.initiatorId !== uid && !session.invitedIds.includes(uid)) return;
      session.participants.add(uid);

      try {
        await Call.findByIdAndUpdate(session.dbCallId, {
          status: 'active',
          $addToSet: { participants: user._id },
        });
      } catch {
        // ignore
      }

      const acceptor = user.toJSON();
      session.participants.forEach((pid) => {
        if (pid !== uid) {
          emitToUser(pid, 'call:accepted', {
            callId,
            userId: uid,
            user: acceptor,
          });
        }
      });
    });

    socket.on('call:rejected', async ({ callId, reason = 'declined' } = {}) => {
      const session = activeCalls.get(callId);
      if (!session) return;
      if (!session.invitedIds.includes(uid) && session.initiatorId !== uid) return;

      session.invitedIds = session.invitedIds.filter((id) => id !== uid);
      if (session.invitedIds.length === 0) {
        try {
          await Call.findByIdAndUpdate(session.dbCallId, {
            status: 'rejected',
            endedAt: new Date(),
          });
        } catch {
          // ignore
        }
        activeCalls.delete(callId);
      }

      emitToUser(session.initiatorId, 'call:rejected', {
        callId,
        userId: uid,
        reason,
      });
    });

    socket.on('call:ended', async ({ callId } = {}) => {
      const session = activeCalls.get(callId);
      if (!session) return;
      if (!session.participants.has(uid) && !session.invitedIds.includes(uid)) return;

      try {
        await Call.findByIdAndUpdate(session.dbCallId, {
          status: 'ended',
          endedAt: new Date(),
          durationSeconds: Math.max(0, Math.floor((Date.now() - session.startedAt) / 1000)),
        });
      } catch {
        // ignore
      }

      const notifyTargets = new Set([...session.participants, ...session.invitedIds]);
      notifyTargets.forEach((pid) => {
        emitToUser(pid, 'call:ended', {
          callId,
          endedBy: uid,
        });
      });
      activeCalls.delete(callId);
    });

    socket.on('call:signal', ({ targetUserId, callId, channelId, signal } = {}) => {
      if (!isValidObjectId(targetUserId) || !signal) return;

      // A call signal only goes between people on the same call.
      if (callId) {
        const session = activeCalls.get(callId);
        const allowed = new Set([
          ...(session ? session.participants : []),
          ...(session ? session.invitedIds : []),
        ]);
        if (session && (!allowed.has(uid) || !allowed.has(targetUserId))) return;
      }

      emitToUser(targetUserId, 'call:signal', {
        fromUserId: uid,
        fromUser: user.toJSON(),
        callId: callId || null,
        channelId: channelId || null,
        signal,
      });
    });

    socket.on('disconnect', async () => {
      for (const [channelId, room] of voiceRooms.entries()) {
        // Only the socket that owns the voice seat may free it (other tabs stay connected).
        if (room.has(uid) && room.get(uid).socketId === socket.id) {
          await leaveVoiceRoom(io, socket, channelId, uid);
        }
      }

      // Close any call this socket was part of so no ringing record is left behind.
      for (const [callId, session] of activeCalls.entries()) {
        if (session.initiatorId === uid || session.participants.has(uid)) {
          try {
            await Call.findByIdAndUpdate(session.dbCallId, {
              status: session.participants.size > 1 ? 'ended' : 'missed',
              endedAt: new Date(),
              durationSeconds: Math.max(
                0,
                Math.floor((Date.now() - session.startedAt) / 1000)
              ),
            });
          } catch {
            // ignore
          }
          const notifyTargets = new Set([...session.participants, ...session.invitedIds]);
          notifyTargets.delete(uid);
          notifyTargets.forEach((pid) =>
            emitToUser(pid, 'call:ended', { callId, endedBy: uid })
          );
          activeCalls.delete(callId);
        }
      }

      const remaining = unregisterUserSocket(uid, socket.id);
      if (remaining === 0) {
        const lastSeen = new Date();
        // Keep a status the user picked on purpose ("away") instead of forcing offline.
        let status = 'offline';
        try {
          const current = await User.findById(uid).select('status');
          if (current?.status === 'away') status = 'away';
          await User.findByIdAndUpdate(uid, { status, lastSeen });
        } catch {
          // ignore
        }
        io.to('global').emit('user:offline', {
          userId: uid,
          status,
          lastSeen: lastSeen.toISOString(),
        });
      }
    });
  });
}

async function leaveVoiceRoom(io, socket, channelId, userId) {
  const room = voiceRooms.get(channelId);
  if (!room || !room.has(userId)) return;
  room.delete(userId);

  if (room.size === 0) voiceRooms.delete(channelId);

  if (isValidObjectId(channelId)) {
    try {
      const channel = await Channel.findById(channelId);
      if (channel) {
        channel.activeVoiceMembers = Array.from(room.keys());
        await channel.save();
        voiceTeamIds.set(channelId, channel.teamId.toString());
        broadcastVoiceParticipants(io, channelId);
      }
    } catch {
      // ignore
    }
  }
  socket.leave(`channel:${channelId}`);
  socket.to(`channel:${channelId}`).emit('voice:peer-left', {
    channelId,
    userId,
  });
}

module.exports = initSockets;
