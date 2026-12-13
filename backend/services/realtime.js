/**
 * Registry for Socket.IO server instance & active socket presence maps
 * so REST controllers can emit real-time notifications and events cleanly.
 */
let ioInstance = null;
const userSockets = new Map(); // userId -> Set<socketId>

function setIO(io) {
  ioInstance = io;
}

function registerUserSocket(userId, socketId) {
  if (!userSockets.has(userId)) {
    userSockets.set(userId, new Set());
  }
  userSockets.get(userId).add(socketId);
}

function unregisterUserSocket(userId, socketId) {
  const set = userSockets.get(userId);
  if (!set) return 0;
  set.delete(socketId);
  if (set.size === 0) {
    userSockets.delete(userId);
    return 0;
  }
  return set.size;
}

function emitToUser(userId, event, payload) {
  if (!ioInstance) return;
  ioInstance.to(`user:${userId}`).emit(event, payload);
}

function emitToRoom(room, event, payload) {
  if (!ioInstance) return;
  ioInstance.to(room).emit(event, payload);
}

// Put every open socket of one user into a room (used when a chat or team is created later).
function joinUserToRoom(userId, room) {
  if (!ioInstance) return;
  ioInstance.in(`user:${userId}`).socketsJoin(room);
}

function leaveUserFromRoom(userId, room) {
  if (!ioInstance) return;
  ioInstance.in(`user:${userId}`).socketsLeave(room);
}

module.exports = {
  setIO,
  registerUserSocket,
  unregisterUserSocket,
  emitToUser,
  emitToRoom,
  joinUserToRoom,
  leaveUserFromRoom,
};
