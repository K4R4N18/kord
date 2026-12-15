/**
 * Focused commitment test with in-memory model stubs.
 * This checks controller rules and the reminder timer without needing MongoDB.
 */
const assert = require('assert');
const Module = require('module');

const ids = {
  creator: 'aaaaaaaaaaaaaaaaaaaaaaaa',
  assignee: 'bbbbbbbbbbbbbbbbbbbbbbbb',
  outsider: 'cccccccccccccccccccccccc',
  dmId: 'dddddddddddddddddddddddd',
  groupId: '111111111111111111111111',
  channelId: 'eeeeeeeeeeeeeeeeeeeeeeee',
  teamId: 'ffffffffffffffffffffffff',
  msgDm: '100000000000000000000001',
  msgDmSecond: '100000000000000000000002',
  msgGroup: '200000000000000000000001',
  msgChannel: '300000000000000000000001',
  msgEncrypted: '400000000000000000000001',
  msgDeleted: '500000000000000000000001',
};

let idCounter = 1;
function nextId() {
  idCounter += 1;
  return `abcdef${idCounter.toString(16).padStart(18, '0')}`;
}

// ---- in-memory data ----

const users = [
  { _id: ids.creator, id: ids.creator, name: 'Alice Creator', username: 'alice', avatar: '', notificationsEnabled: true },
  { _id: ids.assignee, id: ids.assignee, name: 'Bob Owner', username: 'bob', avatar: '', notificationsEnabled: true },
  { _id: ids.outsider, id: ids.outsider, name: 'Cara Outsider', username: 'cara', avatar: '', notificationsEnabled: true },
];

const messages = [
  {
    _id: ids.msgDm,
    targetType: 'dm',
    targetId: ids.dmId,
    senderId: ids.creator,
    content: 'Send the report by Friday',
    encrypted: false,
    deleted: false,
  },
  {
    _id: ids.msgDmSecond,
    targetType: 'dm',
    targetId: ids.dmId,
    senderId: ids.creator,
    content: 'Book the room',
    encrypted: false,
    deleted: false,
  },
  {
    _id: ids.msgGroup,
    targetType: 'group',
    targetId: ids.groupId,
    senderId: ids.creator,
    content: 'Fix the login bug',
    encrypted: false,
    deleted: false,
  },
  {
    _id: ids.msgChannel,
    targetType: 'channel',
    targetId: ids.channelId,
    senderId: ids.creator,
    content: 'Draft the release notes',
    encrypted: false,
    deleted: false,
  },
  {
    _id: ids.msgEncrypted,
    targetType: 'dm',
    targetId: ids.dmId,
    senderId: ids.creator,
    content: '🔒 [End-to-End Encrypted Message]',
    encrypted: true,
    deleted: false,
  },
  {
    _id: ids.msgDeleted,
    targetType: 'dm',
    targetId: ids.dmId,
    senderId: ids.creator,
    content: 'This message was deleted.',
    encrypted: false,
    deleted: true,
  },
];

const commitments = [];
const notifications = [];
const events = [];

const roomMembers = {
  [`dm:${ids.dmId}`]: [ids.creator, ids.assignee],
  [`group:${ids.groupId}`]: [ids.creator, ids.assignee],
  [`channel:${ids.channelId}`]: [ids.creator, ids.assignee],
};

function matches(doc, filter = {}) {
  for (const [key, expected] of Object.entries(filter)) {
    if (key === '$or') {
      if (!expected.some((sub) => matches(doc, sub))) return false;
      continue;
    }
    if (key === '$expr') {
      const [leftRef, rightRef] = expected.$lt;
      const left = doc[leftRef.slice(1)];
      const right = doc[rightRef.slice(1)];
      if (left == null) continue;
      if (!(new Date(left).getTime() < new Date(right).getTime())) return false;
      continue;
    }
    const actual = doc[key];
    if (expected === null) {
      if (actual !== null && actual !== undefined) return false;
    } else if (expected && typeof expected === 'object' && '$in' in expected) {
      if (!expected.$in.map(String).includes(String(actual))) return false;
    } else if (expected && typeof expected === 'object' && '$lte' in expected) {
      if (new Date(actual).getTime() > new Date(expected.$lte).getTime()) return false;
    } else if (String(actual) !== String(expected)) {
      return false;
    }
  }
  return true;
}

function sortDocs(list, spec = {}) {
  const entries = Object.entries(spec);
  if (!entries.length) return list;
  return [...list].sort((a, b) => {
    for (const [key, direction] of entries) {
      const av = a[key] instanceof Date ? a[key].getTime() : a[key];
      const bv = b[key] instanceof Date ? b[key].getTime() : b[key];
      if (av < bv) return direction < 0 ? 1 : -1;
      if (av > bv) return direction < 0 ? -1 : 1;
    }
    return 0;
  });
}

function createDoc(collection, data) {
  const now = new Date();
  const doc = {
    _id: nextId(),
    createdAt: now,
    updatedAt: now,
    ...data,
  };
  doc.toJSON = () => ({ ...doc, id: doc._id, toJSON: undefined, save: undefined });
  doc.save = async () => {
    doc.updatedAt = new Date();
    return doc;
  };
  collection.push(doc);
  return doc;
}

function normalizeCommitment(data) {
  return {
    targetType: data.targetType,
    targetId: String(data.targetId),
    messageId: String(data.messageId),
    title: data.title,
    assigneeId: String(data.assigneeId),
    createdBy: String(data.createdBy),
    dueAt: new Date(data.dueAt),
    status: data.status || 'open',
    completedBy: data.completedBy ? String(data.completedBy) : null,
    completedAt: data.completedAt || null,
    lastReminderAt: data.lastReminderAt || null,
  };
}

const Commitment = {
  exists: async (filter) => commitments.find((c) => matches(c, filter)) || null,
  create: async (data) => {
    const normalized = normalizeCommitment(data);
    if (
      normalized.status === 'open' &&
      commitments.some((c) => c.messageId === normalized.messageId && c.status === 'open')
    ) {
      const err = new Error('duplicate key');
      err.code = 11000;
      throw err;
    }
    return createDoc(commitments, normalized);
  },
  find: (filter = {}) => {
    const list = commitments.filter((c) => matches(c, filter));
    return {
      sort: async (spec) => sortDocs([...list], spec),
      then: (resolve, reject) => Promise.resolve(sortDocs([...list], {})).then(resolve, reject),
    };
  },
  findById: async (id) => commitments.find((c) => c._id === String(id)) || null,
  findOneAndUpdate: async (filter, update) => {
    const doc = commitments.find((c) => matches(c, filter));
    if (!doc) return null;
    if (update.$set) Object.assign(doc, update.$set);
    doc.updatedAt = new Date();
    return doc;
  },
};

const Message = {
  findById: async (id) => messages.find((m) => m._id === String(id)) || null,
};

const User = {
  find: (filter = {}) => {
    const list = users.filter((u) => matches(u, filter));
    return {
      select: async () => list,
      then: (resolve, reject) => Promise.resolve(list).then(resolve, reject),
    };
  },
  findById: (id) => {
    const user = users.find((u) => u._id === String(id)) || null;
    return {
      select: async () => user,
      then: (resolve, reject) => Promise.resolve(user).then(resolve, reject),
    };
  },
};

const Notification = {
  create: async (data) => {
    const doc = createDoc(notifications, {
      ...data,
      userId: String(data.userId),
      actorId: String(data.actorId),
      read: false,
    });
    return doc;
  },
};

const Channel = {
  findById: (id) => ({
    select: async () => (String(id) === ids.channelId ? { _id: ids.channelId, teamId: ids.teamId } : null),
  }),
};

const permissions = {
  canAccessTarget: async (userId, targetType, targetId) => {
    const members = roomMembers[`${targetType}:${targetId}`] || [];
    if (!members.includes(String(userId))) {
      return { ok: false, status: 403, error: 'Access denied to this conversation.' };
    }
    return { ok: true, entity: { _id: targetId, participants: members, members } };
  },
  canPostToTarget: async () => ({ ok: true, entity: {} }),
  getTeamMemberRole: () => 'Member',
  hasTeamRole: () => true,
};

const realtime = {
  emitToRoom: (room, event, payload) => events.push({ scope: 'room', room, event, payload }),
  emitToUser: (userId, event, payload) => events.push({ scope: 'user', userId, event, payload }),
  joinUserToRoom: () => {},
  leaveUserFromRoom: () => {},
  setIO: () => {},
  registerUserSocket: () => {},
  unregisterUserSocket: () => {},
};

// ---- swap modules before loading the controller and reminder service ----

const originalLoad = Module._load;
const stubs = new Map([
  [require.resolve('../models/Commitment'), Commitment],
  [require.resolve('../models/Message'), Message],
  [require.resolve('../models/User'), User],
  [require.resolve('../models/Notification'), Notification],
  [require.resolve('../models/Channel'), Channel],
  [require.resolve('../services/permissions'), permissions],
  [require.resolve('../services/realtime'), realtime],
]);
Module._load = function patchedLoad(request, parent, isMain) {
  if (parent) {
    try {
      const resolved = Module._resolveFilename(request, parent, isMain);
      if (stubs.has(resolved)) return stubs.get(resolved);
    } catch {
      // fall through to the real loader
    }
  }
  return originalLoad.call(this, request, parent, isMain);
};

const commitmentController = require('../controllers/commitmentController');
const { checkOverdueCommitments } = require('../services/commitmentReminder');

function request(userId, { params = {}, body = {}, query = {} } = {}) {
  const user = users.find((u) => u._id === userId);
  return { user, params, body, query, headers: {} };
}

async function call(handler, userId, options) {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  await handler(request(userId, options), res, (err) => {
    throw err;
  });
  return res;
}

async function main() {
  const soon = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const later = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
  const past = new Date(Date.now() - 60 * 1000).toISOString();

  // 1. Create from a plain message: default title, card event, owner notification.
  let res = await call(commitmentController.createCommitment, ids.creator, {
    params: { id: ids.msgDm },
    body: { assigneeId: ids.assignee, dueAt: soon },
  });
  assert.strictEqual(res.statusCode, 201, JSON.stringify(res.body));
  const first = res.body.commitment;
  assert.strictEqual(first.title, 'Send the report by Friday');
  assert.strictEqual(first.status, 'open');
  assert.strictEqual(first.assignee.id, ids.assignee);
  assert.strictEqual(first.creator.id, ids.creator);
  assert.ok(events.some((e) => e.scope === 'room' && e.room === `dm:${ids.dmId}` && e.event === 'commitment:created'));
  const firstNotification = notifications.find((n) => n.type === 'commitment' && n.userId === ids.assignee);
  assert.ok(firstNotification, 'owner should get a commitment notification');
  assert.strictEqual(firstNotification.link, `/app/dm/${ids.dmId}?message=${ids.msgDm}`);
  assert.ok(events.some((e) => e.scope === 'user' && e.userId === ids.assignee && e.event === 'notification:new'));

  // 2. Only one open commitment per message.
  res = await call(commitmentController.createCommitment, ids.creator, {
    params: { id: ids.msgDm },
    body: { assigneeId: ids.assignee, dueAt: later },
  });
  assert.strictEqual(res.statusCode, 409);

  // 3. Listing requires access to the chat.
  res = await call(commitmentController.listCommitments, ids.creator, {
    query: { targetType: 'dm', targetId: ids.dmId },
  });
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.body.commitments.length, 1);
  res = await call(commitmentController.listCommitments, ids.outsider, {
    query: { targetType: 'dm', targetId: ids.dmId },
  });
  assert.strictEqual(res.statusCode, 403);

  // 4. Assignee must be a chat member; deleted and unreadable E2EE messages are guarded.
  res = await call(commitmentController.createCommitment, ids.creator, {
    params: { id: ids.msgGroup },
    body: { assigneeId: ids.outsider, dueAt: soon },
  });
  assert.strictEqual(res.statusCode, 400, 'outsider cannot be assignee');
  res = await call(commitmentController.createCommitment, ids.creator, {
    params: { id: ids.msgDeleted },
    body: { assigneeId: ids.assignee, dueAt: soon },
  });
  assert.strictEqual(res.statusCode, 400, 'deleted message is rejected');
  res = await call(commitmentController.createCommitment, ids.creator, {
    params: { id: ids.msgEncrypted },
    body: { assigneeId: ids.assignee, dueAt: soon },
  });
  assert.strictEqual(res.statusCode, 400, 'encrypted message needs a title');
  res = await call(commitmentController.createCommitment, ids.creator, {
    params: { id: ids.msgEncrypted },
    body: { assigneeId: ids.assignee, dueAt: soon, title: 'Encrypted task' },
  });
  assert.strictEqual(res.statusCode, 201);
  const encryptedCommitment = res.body.commitment;
  assert.strictEqual(encryptedCommitment.title, 'Encrypted task');

  // 5. Edit: only the creator, and a due-date change clears the old reminder.
  res = await call(commitmentController.updateCommitment, ids.assignee, {
    params: { id: first.id },
    body: { title: 'Not mine to edit' },
  });
  assert.strictEqual(res.statusCode, 403, 'assignee cannot edit the title');
  res = await call(commitmentController.updateCommitment, ids.outsider, {
    params: { id: first.id },
    body: { title: 'Outsider edit' },
  });
  assert.strictEqual(res.statusCode, 403, 'outsider cannot edit');
  res = await call(commitmentController.updateCommitment, ids.creator, {
    params: { id: first.id },
    body: { title: 'Send the final report', dueAt: later },
  });
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.body.commitment.title, 'Send the final report');
  assert.ok(events.some((e) => e.event === 'commitment:updated' && e.payload.commitment.id === first.id));

  // 6. Complete by the assignee, then close is final and frees the message for a new commitment.
  res = await call(commitmentController.updateCommitment, ids.assignee, {
    params: { id: first.id },
    body: { status: 'done' },
  });
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.body.commitment.status, 'done');
  assert.strictEqual(res.body.commitment.completedBy, ids.assignee);
  assert.ok(res.body.commitment.completedAt);
  assert.ok(events.some((e) => e.event === 'commitment:completed' && e.payload.commitment.id === first.id));
  res = await call(commitmentController.updateCommitment, ids.creator, {
    params: { id: first.id },
    body: { status: 'cancelled' },
  });
  assert.strictEqual(res.statusCode, 400, 'closed commitments cannot close again');
  res = await call(commitmentController.createCommitment, ids.creator, {
    params: { id: ids.msgDm },
    body: { assigneeId: ids.assignee, dueAt: later, title: 'Follow up' },
  });
  assert.strictEqual(res.statusCode, 201, 'a new commitment is allowed after the first closed');
  const followUp = res.body.commitment;

  // 7. Cancel by the creator, then list shows open + closed.
  res = await call(commitmentController.updateCommitment, ids.creator, {
    params: { id: encryptedCommitment.id },
    body: { status: 'cancelled' },
  });
  assert.strictEqual(res.statusCode, 200, JSON.stringify(res.body));
  assert.strictEqual(res.body.commitment.status, 'cancelled');
  assert.ok(events.some((e) => e.event === 'commitment:cancelled' && e.payload.commitment.id === encryptedCommitment.id));

  // 8. Cancel is also allowed for the assignee on a group commitment.
  res = await call(commitmentController.createCommitment, ids.creator, {
    params: { id: ids.msgGroup },
    body: { assigneeId: ids.assignee, dueAt: soon },
  });
  assert.strictEqual(res.statusCode, 201);
  const groupCommitment = res.body.commitment;
  assert.strictEqual(groupCommitment.title, 'Fix the login bug');
  res = await call(commitmentController.updateCommitment, ids.assignee, {
    params: { id: groupCommitment.id },
    body: { status: 'cancelled' },
  });
  assert.strictEqual(res.statusCode, 200, 'assignee can cancel');
  assert.strictEqual(res.body.commitment.status, 'cancelled');

  // 9. Channel commitment past its deadline: reminder fires once, then stays quiet.
  res = await call(commitmentController.createCommitment, ids.creator, {
    params: { id: ids.msgChannel },
    body: { assigneeId: ids.assignee, dueAt: past },
  });
  assert.strictEqual(res.statusCode, 201);
  const channelCommitment = res.body.commitment;
  const channelNotification = notifications.find((n) => n.link && n.link.includes('/app/teams/'));
  assert.ok(channelNotification, 'channel notification link uses the team path');
  assert.strictEqual(
    channelNotification.link,
    `/app/teams/${ids.teamId}/channels/${ids.channelId}?message=${ids.msgChannel}`
  );

  const beforeReminder = notifications.length;
  const now = new Date();
  const remindedFirst = await checkOverdueCommitments(now);
  assert.strictEqual(remindedFirst, 1, 'one overdue commitment is reminded');
  const claimed = commitments.find((c) => c._id === channelCommitment.id);
  assert.ok(claimed.lastReminderAt, 'lastReminderAt is stamped');
  assert.strictEqual(notifications.length, beforeReminder + 1, 'one reminder notification is created');
  const overdueNotification = notifications[notifications.length - 1];
  assert.strictEqual(overdueNotification.type, 'commitment');
  assert.strictEqual(overdueNotification.userId, ids.assignee);
  assert.strictEqual(overdueNotification.title, 'Commitment overdue: Draft the release notes');
  assert.ok(
    events.some(
      (e) =>
        e.event === 'commitment:overdue' &&
        e.scope === 'room' &&
        e.room === `channel:${ids.channelId}` &&
        e.payload.commitment.id === channelCommitment.id
    ),
    'overdue event reaches the chat room'
  );
  assert.ok(
    events.some(
      (e) =>
        e.event === 'commitment:overdue' &&
        e.scope === 'user' &&
        e.userId === ids.assignee &&
        e.payload.commitment.id === channelCommitment.id
    ),
    'overdue event reaches the assignee'
  );

  const remindedAgain = await checkOverdueCommitments(new Date(now.getTime() + 60000));
  assert.strictEqual(remindedAgain, 0, 'the same deadline is not reminded twice');
  assert.strictEqual(notifications.length, beforeReminder + 1);

  // Editing the deadline clears the reminder so a new deadline can remind again.
  const moved = await call(commitmentController.updateCommitment, ids.creator, {
    params: { id: followUp.id },
    body: { dueAt: past },
  });
  assert.strictEqual(moved.statusCode, 200);
  assert.strictEqual(moved.body.commitment.lastReminderAt, null, 'a new deadline clears the reminder stamp');
  const remindedAfterEdit = await checkOverdueCommitments(new Date(now.getTime() + 120000));
  assert.strictEqual(remindedAfterEdit, 1, 'a new overdue deadline reminds again');
  assert.ok(commitments.find((c) => c._id === followUp.id).lastReminderAt, 'new deadline is stamped');

  // 10. /mine returns only commitments assigned to the caller.
  res = await call(commitmentController.listMyCommitments, ids.assignee, { query: {} });
  assert.strictEqual(res.statusCode, 200);
  assert.ok(res.body.commitments.length >= 3);
  assert.ok(res.body.commitments.every((c) => c.assigneeId === ids.assignee));
  res = await call(commitmentController.listMyCommitments, ids.outsider, { query: {} });
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(res.body.commitments.length, 0);

  console.log('PASS create/list/access checks');
  console.log('PASS edit/complete/cancel lifecycle and one-open-per-message rule');
  console.log('PASS overdue reminder fires once and reaches owner + chat room');
  console.log('PASS E2EE title rule, deleted-message guard, channel link');
  console.log(`Summary: ${commitments.length} commitments, ${notifications.length} notifications, ${events.length} realtime events`);
}

main().catch((err) => {
  console.error('FAIL', err.stack || err.message);
  process.exit(1);
});
