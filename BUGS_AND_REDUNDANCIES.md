# Kord Codebase Audit: Bugs & Redundancies

Generated: 2026-12-12  
Baseline checks at audit time: `node --check` on all `backend/**/*.js` files passed; `vite build` in `frontend/` passed.

Fix session 2026-12-13: the Part 1 A security block is closed (SEC-01 to SEC-09), plus RT-02, RT-10, BE-01, BE-02, BE-05 (notifications), BE-06, RED-BE-01, RED-BE-05, RED-FE-01, RED-DEAD-02. Verified with a 42-check API run against a live server (42 passed, 0 failed) and `vite build` (exit 0). Test users, messages and uploaded files were removed afterwards.

Fix session 2026-12-13 (part 2): every remaining Part 1 item is closed. 20 live socket and API checks passed, `node --check` on the changed backend files passed, and `npm run build` exited 0. No test users, calls or uploaded files were left behind. Items marked "build only" were not looked at in a browser.

- RT-01: DM and group messages go out only through `user:` rooms (one delivery per message). The sidebar de-dupes by message id, ignores your own messages, and clears the counter on `message:read`.
- RT-02: ChatView joins and leaves only channel rooms, so DM and group rooms stay joined.
- RT-03: `socketsJoin`/`socketsLeave` helpers add new DM, group and team members and evict removed ones. Accepting an invite joins the team room, and `team:removed`/`group:removed` update the sidebar.
- RT-04: group and team broadcasts drop `unreadCount`, `isMuted` and `myRole`; the client keeps its own values.
- RT-05: the sidebar now handles `message:updated`, `user:updated` and `invitation:received`.
- RT-06: `channel:created` de-duplicates by channel id.
- RT-07: the socket lifecycle keys off `user.id`, the socket is real state, and logout resets calls, voice, media, presence and typing.
- RT-08: presence writes skip a socket that already left, and an explicit "away" survives reconnect and disconnect.
- RT-09: async socket handlers run through a `safe()` wrapper; the test run logged no unhandled rejections.
- RT-10: closed in the first session and re-checked in this one.
- RTC-01: AppLayout keeps one hidden remote `<audio>` per peer on every page except the call and voice pages (build only).
- RTC-02: `call:ended` reads `incomingCall` from a ref.
- RTC-03: a disconnect frees the voice seat only for the socket that owns it, joining a second room leaves the first, and stale `activeVoiceMembers` are cleared on startup.
- RTC-04: `channel:join` sends an ack, and push-to-talk mutes only after that ack.
- RTC-05: camera and screen-share changes renegotiate, stopping a share restores the camera, the screen track is stopped, and `localStream` is replaced rather than mutated (build only).
- RTC-06: failed connections are removed from the map, and ICE candidates wait in a queue until the remote description exists.
- RTC-07: a call ends before a voice join, mute clears the speaking flag, device changes swap live tracks, a mic click turns push-to-talk off, `VideoTile` watches track state, and the voice grid falls back to `activeVoiceMembers` (build only).
- RTC-08: invite ids are filtered to target members, call ids are validated, accept/reject/end/signal check membership, a rejected call leaves `activeCalls`, and a disconnect ends its calls and closes their DB records.
- E2EE-01: decryption prefers the sender key stored in the message and keeps up to five earlier local key pairs.
- E2EE-02: deleting a message clears `ciphertext`/`encrypted` on the server, and ChatView never shows cached plaintext for a deleted message.
- E2EE-03: enabling E2EE needs the peer key, and a send in an encrypted chat without keys is blocked with a toast.
- E2EE-04: pinned E2EE messages decrypt inside `RightPanel` (build only).
- FE-01: avatars are resized by `frontend/src/utils/avatar.js` before upload; small GIFs stay as they are.
- FE-02: an Admin no longer gets a wrong role select for another Admin.
- FE-03: thread changes reset draft, attachments, recorder, decrypted map and typing timer; search results are not mixed with live messages; reply and edit clear each other; Delete shows only for the author or a moderator; drag-leave ignores child elements. The reaction picker already lives inside the hover group, so only `focus-within` was added.
- FE-04: `VoiceNote` waits for `play()` and resets on attachment change; the inbox clears the right panel and ignores `AbortError`.
- FE-05: team details come from the workspace context, channel descriptions fall back to `''`, invalid DM/group/team/channel/voice ids show a "not available" panel instead of endless loading or the directory, the people search is debounced and cancellable, the right panel closes its add-member form on chat change, and logout clears the active team and panel.
- FE-06: the clipboard write is awaited and reported honestly; a used-up link shows "Limit reached".
- FE-07: the landing route waits for auth, the notification badge drops only for unread items, the closing links use `<Link>`, and attachment-only previews show the attachment name.

Use the checkboxes below to track fixes across sessions. Items are grouped by domain and priority.

---

## Part 1: Bugs

### A. Security & Authorization (`P0` / `P1`)

- [x] **SEC-01: Unauthenticated `/uploads` static serving & Stored XSS via `.svg`**
  - **Where:** `backend/index.js:47,61` (`contentSecurityPolicy: false`, `app.use('/uploads', express.static(...))`); `backend/middleware/upload.js:12,28` (`ALLOWED_EXTENSIONS`, `ALLOWED_EXACT_MIMES`)
  - **Issue:** Uploaded files are served publicly at `/uploads/<filename>` without authentication. `.svg` (`image/svg+xml`) is permitted and served inline with CSP disabled, enabling Stored XSS if opened directly. `ALLOWED_EXACT_MIMES` also allows `application/octet-stream`, weakening MIME filtering, while `ALLOWED_MIME_PREFIXES` includes `video/` even though `.mp4`/`.mov`/etc. are absent from `ALLOWED_EXTENSIONS`.
  - **Fix direction:** Remove `.svg` (or force `Content-Disposition: attachment` + `X-Content-Type-Options: nosniff`), protect upload access behind auth/authorization, and align `ALLOWED_EXTENSIONS` with `ALLOWED_MIME_PREFIXES`.

- [x] **SEC-02: IDOR on file downloads (`downloadFile`)**
  - **Where:** `backend/controllers/fileController.js:50-63` (`downloadFile`)
  - **Issue:** Any authenticated user can download any `Attachment` by ID without verifying that they uploaded it or have access to the conversation, group, or channel referencing it.
  - **Fix direction:** Verify uploader ownership or message-target membership via `canAccessTarget` before serving the file.

- [x] **SEC-03: IDOR & missing input validation in Call REST endpoints**
  - **Where:** `backend/controllers/callController.js:36-54` (`createCallRecord`), `56-63` (`getCall`)
  - **Issue:** `createCallRecord` does not call `canAccessTarget(req.user.id, scope, targetId)`, does not validate `scope`, and calls `participantIds.filter(...)` without `Array.isArray(participantIds)` (throwing HTTP 500 on non-array input). `getCall` returns any call record to any authenticated user without checking `initiatorId` or `participants`.
  - **Fix direction:** Enforce `canAccessTarget` on `createCallRecord`, validate `scope` and `participantIds`, and enforce participant/initiator authorization on `getCall`.

- [x] **SEC-04: Direct email invitations & link rejections lack validation**
  - **Where:** `backend/controllers/invitationController.js:174-176` (`acceptInvitation`), `214-223` (`rejectInvitation`)
  - **Issue:** When `inv.type === 'direct'` and `inv.invitedUserId` is `null` (invited by email before registration), the recipient check is skipped instead of matching `inv.invitedEmail === req.user.email.toLowerCase()`. Any authenticated user with the token can accept or reject it. Additionally, `rejectInvitation` does not restrict to `inv.type === 'direct'` or `inv.status === 'pending'`, allowing any user to mark a shared `link` invitation `'rejected'` and break it for everyone.
  - **Fix direction:** Enforce `inv.invitedEmail === req.user.email.toLowerCase()` when `invitedUserId` is null, and restrict `rejectInvitation` to pending `direct` invitations for the intended recipient.

- [x] **SEC-05: Unauthenticated PII leak on `GET /api/invitations/token/:token`**
  - **Where:** `backend/routes/invitationRoutes.js:5`; `backend/controllers/invitationController.js:32-55,156-161` (`hydrateInvitations`, `getInvitationByToken`)
  - **Issue:** The public route returns full `inviter` and `invitee` `User.toJSON()` payloads (including `email`) plus `invitedEmail`.
  - **Fix direction:** Return a minimal public projection (e.g., team name/avatar/memberCount, role, expiry, validity, inviter display name only).

- [x] **SEC-06: Removed/muted users can edit or delete old messages; deleted messages can be mutated**
  - **Where:** `backend/controllers/messageController.js:241-262` (`editMessage`), `264-296` (`deleteMessage`), `298-328` (`toggleReaction`), `330-356` (`togglePin`)
  - **Issue:** `editMessage` and `deleteMessage` do not check `canAccessTarget` / `canPostToTarget` when `msg.senderId.toString() === req.user.id`, letting removed or restricted users edit/delete old messages. None of the four handlers check `if (msg.deleted)`.
  - **Fix direction:** Verify active membership/posting permission on edit/delete and reject operations on messages with `msg.deleted === true`.

- [x] **SEC-07: Socket `message:send` bypasses attachment sanitization**
  - **Where:** `backend/sockets/socketHandler.js:161-205` (`message:send`)
  - **Issue:** Saves raw `payload.attachments` directly to MongoDB without `sanitizeAttachments`, and skips `unreadCounts`, `updatedAt`, and `Notification` creation (diverging from REST `sendMessage`).
  - **Fix direction:** Either remove unused `message:send` or share one service function with `messageController.sendMessage`.

- [x] **SEC-08: Unsanitized `avatar` URIs & unbounded `Mixed` fields** _(Fixed — `sanitizeAvatar` allows only http(s) or raster data URLs, `validateE2EEPublicKey` runs on profile updates, and `sendMessage` now runs `validateCiphertext` on every envelope.)_
  - **Where:** `backend/controllers/authController.js:121-123` (`setupProfile`), `backend/controllers/userController.js:72-77` (`updateProfile`), `backend/controllers/groupController.js:73,121`, `backend/controllers/teamController.js:71,119`, `backend/controllers/messageController.js:126`
  - **Issue:** `avatar` accepts arbitrary strings (`javascript:`, raw SVG data URLs, etc.) without scheme validation. `e2eePublicKey` and `ciphertext` accept arbitrary unvalidated `Mixed` shapes/sizes.
  - **Fix direction:** Validate `avatar` schemes (`https://`, `http://`, or safe raster `data:image/(png|jpeg|webp|gif);base64,...` / server-generated SVG) and validate `e2eePublicKey`/`ciphertext` structure.

- [x] **SEC-09: JWT secret fallback, `?token=` query leaks & session revocation gaps**
  - **Where:** `backend/config/env.js:9`; `backend/middleware/auth.js:22`; `backend/controllers/authController.js:130-144,153`; `frontend/src/utils/api.js:27`
  - **Issue:** `env.js` falls back to a hardcoded `jwtSecret` even in `production`. `requireAuth` and `buildDownloadUrl` pass/accept JWTs in `?token=` query strings (leaking tokens to logs/history/`Referer`). `logout` caps `revokedSessions` via `.slice(-20)` (re-enabling older sessions after >20 logouts within 7 days), and `changePassword` does not invalidate existing sessions.
  - **Fix direction:** Fail fast in production if `JWT_SECRET` is unset, use `fetch` + `Authorization` header (blob download) instead of `?token=`, store a `tokenVersion` / `passwordChangedAt` timestamp on `User` rather than a capped array.

---

### B. Real-Time Messaging, Socket Rooms & State Sync (`P1`)

- [x] **RT-01: DM/Group `unreadCount` double-increments & `message:receive` fires twice**
  - **Where:** `backend/controllers/messageController.js:227-236` (`sendMessage`); `frontend/src/context/WorkspaceContext.jsx:59-93` (`handleNewMessage`)
  - **Issue:** Backend emits `message:receive` to both the room (`dm:<id>` / `group:<id>`) and `emitToUser(uid, ...)` for every participant/member. Since connected sockets are already in those rooms, clients receive `message:receive` twice. `ChatView` deduplicates by `m.id`, but `WorkspaceContext.handleNewMessage` increments `unreadCount` twice per message (and even when the user currently has that chat open), and never listens to `message:read` to clear it.
  - **Fix direction:** Emit either to the room (when rooms are kept synced) or to `user:<uid>` (not both), deduplicate in `WorkspaceContext`, skip incrementing when viewing that active thread, and listen to `message:read`.

- [x] **RT-02: `ChatView` unsubscribes sockets from DM/group rooms on unmount**
  - **Where:** `frontend/src/components/chat/ChatView.jsx:145-196`; `backend/sockets/socketHandler.js:110-117`
  - **Issue:** `ChatView` emits `channel:join` on mount and `channel:leave` (`mode: 'text'`) on cleanup for all `targetType`s. For `dm` and `group`, `socketHandler` runs `socket.leave('dm:...')` / `socket.leave('group:...')`, permanently unsubscribing the socket from `message:updated`, `target:pinnedUpdated`, and `group:updated` until reconnect.
  - **Fix direction:** Only emit `channel:join`/`channel:leave` for `targetType === 'channel'` (or track active chat subscriptions on the server without leaving persistent DM/group rooms).

- [x] **RT-03: New rooms aren't joined & removed members aren't evicted from Socket.IO rooms**
  - **Where:** `backend/sockets/socketHandler.js:42-49`; `backend/controllers/conversationController.js:33-62`; `backend/controllers/groupController.js:47-103,129-180`; `backend/controllers/teamController.js:55-105,162-186`; `backend/controllers/invitationController.js:163-212`; `frontend/src/context/WorkspaceContext.jsx:137-153`
  - **Issue:** Rooms are only joined on initial socket connection. Newly created DMs/groups/teams and newly added/accepted members never join the rooms on active sockets; removed team/group members are never evicted from `team:`/`channel:`/`group:` rooms and keep receiving live events. `acceptInvitation` also doesn't emit `team:updated` to existing members, and `WorkspaceContext` has no listener for `team:removed` (`teamController.js:182`).
  - **Fix direction:** Add `joinUserToRoom` / `leaveUserFromRoom` helpers in `services/realtime.js` using `io.in('user:' + uid).socketsJoin(...)` / `.socketsLeave(...)`, emit `team:updated` on `acceptInvitation`, and handle `team:removed` in `WorkspaceContext`.

- [x] **RT-04: Room-wide `group:updated` & `team:updated` broadcasts leak actor-specific fields**
  - **Where:** `backend/controllers/groupController.js:124-125,152-153,177-178,207-208`; `backend/controllers/teamController.js:122-123,157-158,183-184,221-222`; `frontend/src/context/WorkspaceContext.jsx:95-104`
  - **Issue:** Backend hydrates the group/team using `req.user._id` and broadcasts that single payload to the entire room. Every group member receives the actor's `unreadCount` and `isMuted`; every team member receives the actor's `myRole` (e.g., `'Owner'`/`'Admin'`). `WorkspaceContext` replaces the entire object in state.
  - **Fix direction:** Broadcast shared fields only (or omit per-user fields in room broadcasts and preserve/recompute `myRole`, `unreadCount`, `isMuted` per recipient).

- [x] **RT-05: Missing frontend listeners for `message:updated`, `user:updated`, and `invitation:received`**
  - **Where:** `frontend/src/context/WorkspaceContext.jsx:137-153`; `frontend/src/context/SocketContext.jsx:221-363`
  - **Issue:** Sidebar `lastMessage` in `WorkspaceContext` never updates on `message:updated` (edits/deletes); peer profile/status/E2EE key updates via `user:updated` (`userController.js:81`) and live invites via `invitation:received` (`invitationController.js:150`) are ignored.

- [x] **RT-06: Duplicate channel appended in `WorkspaceContext` on `channel:created`**
  - **Where:** `frontend/src/context/WorkspaceContext.jsx:106-112`; `frontend/src/pages/TeamWorkspacePage.jsx:66`
  - **Issue:** Creating a channel triggers both `reloadTeam()`/`refreshAll()` and the `channel:created` socket event; `handleChannelCreated` appends `[...(t.channels || []), channel]` without deduplicating by `channel.id`.

- [x] **RT-07: `SocketProvider` reconnects on any `user` edit & leaks state on logout**
  - **Where:** `frontend/src/context/SocketContext.jsx:20,204-212,368,697`
  - **Issue:** The socket effect depends on the full `user` object (`[user, ...]`), tearing down and reconnecting the socket on every `updateProfile` / `completeProfileSetup` call. On logout (`!user`), it never clears `notifications`, `unreadNotifications`, `voiceParticipants`, `activeVoiceChannel`, `incomingCall`, `activeCall`, `presenceMap`, `typingMap`, `localStream`, or `peerConnectionsRef`. Also exposes `socket: socketRef.current` instead of reactive state.
  - **Fix direction:** Key socket lifecycle off `user?.id`, store active socket in state (or state + ref), and reset all session states/streams/PCs on `!user`.

- [x] **RT-08: Presence connect/disconnect race & explicit status overwrite**
  - **Where:** `backend/sockets/socketHandler.js:41-60,403-416`
  - **Issue:** Socket connect awaits DB queries before setting `status: 'online'`, so a fast disconnect during those queries can be overwritten back to `'online'`. Connect also unconditionally overwrites explicit `'away'` / `'offline'` status set via `PATCH /users/me`.

- [x] **RT-09: Unhandled promise rejections in `async` socket handlers**
  - **Where:** `backend/sockets/socketHandler.js:110` (`channel:leave`), `119` (`voice:mute`), `133` (`voice:speaking`), `147` (`voice:hand`), `236` (`typing:start`), `247` (`typing:stop`)
  - **Issue:** `async` listeners have no `try/catch`; DB errors produce unhandled promise rejections.

- [x] **RT-10: `message:read` marks entire thread read when `messageIds` is empty/invalid**
  - **Where:** `backend/sockets/socketHandler.js:212-218`
  - **Issue:** If `validMsgIds.length === 0`, `filter` omits `_id` and marks every message in the thread read. Also diverges from `conversationController.markAsRead` (no socket `message:read` emit) and `groupController.markAsRead` (doesn't update `Message.readBy` or emit `message:read`).

---

### C. WebRTC Calling & Voice Channels (`P1`)

- [x] **RTC-01: Remote audio/video stops when navigating away during an active voice channel or call**
  - **Where:** `frontend/src/pages/VoiceChannelPage.jsx:9-17,72-74`; `frontend/src/pages/CallInterfacePage.jsx:23-62`; `frontend/src/components/layout/AppLayout.jsx:510-542,632-658`
  - **Issue:** `RemoteAudioPlayer` and `VideoTile` are mounted only on those two pages. Navigating away using the sidebar voice dock or active-call mini-bar unmounts the `<audio>`/`<video>` elements and mutes remote peers.
  - **Fix direction:** Mount a persistent remote audio renderer inside `AppLayout` (when not on `CallInterfacePage`).

- [x] **RTC-02: Stale `incomingCall` closure in `call:ended` listener**
  - **Where:** `frontend/src/context/SocketContext.jsx:329-339`
  - **Issue:** `call:ended` checks `incomingCall?.callId === callId`, but `incomingCall` is not in the effect's deps or a ref, so it is always `null`. If the caller cancels before pickup, `IncomingCallModal` remains stuck open.

- [x] **RTC-03: Multi-tab voice disconnect & stale voice room state**
  - **Where:** `backend/sockets/socketHandler.js:76-104,396-401,421-446`
  - **Issue:** `disconnect` removes `uid` from `voiceRooms` without verifying `room.get(uid).socketId === socket.id`, so closing an unrelated browser tab kicks the user out of voice. `leaveVoiceRoom` also never calls `socket.leave('channel:' + channelId)`, joining a second voice channel does not leave the first, and `Channel.activeVoiceMembers` in MongoDB is never cleared on server startup.

- [x] **RTC-04: `joinVoiceChannel` PTT mute race**
  - **Where:** `frontend/src/context/SocketContext.jsx:641-656`
  - **Issue:** Emits `channel:join` and immediately emits `voice:mute`; because the server awaits DB lookups in `channel:join` before inserting into `voiceRooms`, `voice:mute` can arrive first and be ignored.

- [x] **RTC-05: Camera / screen-share track switching lacks SDP renegotiation & leaks tracks**
  - **Where:** `frontend/src/context/SocketContext.jsx:560-620` (`toggleCamera`, `toggleScreenShare`)
  - **Issue:** `toggleCamera` (when starting from audio-only) and `toggleScreenShare` call `pc.addTrack(...)` without creating/sending an SDP offer, so peers never receive the new video track. Stopping screen share calls `acquireLocalMedia(...)` without stopping old tracks or calling `sender.replaceTrack(...)` on existing peer connections. `screenTrack.onended` only flips `screenSharing` state without restoring camera/tracks. Also `toggleCamera` mutates `localStreamRef.current` in place without updating `localStream` reference.

- [x] **RTC-06: Dead `RTCPeerConnection` retained in `peerConnectionsRef`; unbuffered ICE candidates**
  - **Where:** `frontend/src/context/SocketContext.jsx:189-197,341-362`
  - **Issue:** On `connectionState === 'failed' || 'closed'`, `peerUserId` is removed from `remoteStreams` but not deleted from `peerConnectionsRef.current`, returning a dead connection on subsequent calls. ICE candidates arriving before `setRemoteDescription` completes throw and are silently dropped.

- [x] **RTC-07: Voice & Call collide on shared `peerConnectionsRef`/`localStreamRef`; device picker & PTT/mute desync**
  - **Where:** `frontend/src/context/SocketContext.jsx:39-40,436-478,521-558,622-672`; `frontend/src/pages/CallInterfacePage.jsx:25,309-335`; `frontend/src/pages/VoiceChannelPage.jsx:67,234-245`
  - **Issue:**
    - Joining a voice channel calls `closeAllPeerConnections()`/`stopLocalMedia()`, killing an active call's media without clearing `activeCall` (and `endCall` kills voice media without leaving `activeVoiceChannel`).
    - Turning `micMuted` on clears the speaking analyser interval without emitting `voice:speaking { speaking: false }`.
    - Changing `selectedAudioInput` or `selectedVideoInput` mid-call/mid-voice does nothing on active tracks.
    - When `pttEnabled` is true, clicking `toggleMic` overrides PTT mute state.
    - Remote `VideoTile` (`CallInterfacePage.jsx:25`) reads `stream.getVideoTracks().some((t) => t.enabled)` during render, which does not update when a remote peer toggles their camera track.
    - `VoiceChannelPage.jsx:67` reads `voiceParticipants[channel.id] || []`, ignoring `channel.activeVoiceMembers` for peers already in the room before socket connect.

- [x] **RTC-08: Call signaling authorization & `activeCalls` memory/DB leaks**
  - **Where:** `backend/sockets/socketHandler.js:258-395,396-417`
  - **Issue:** `call:initiate` does not validate `Array.isArray(participantIds)` or membership in `targetId`, and uses client-provided `callId` in `activeCalls` while `call:created` emits `callRecord._id`. `call:accepted`, `call:rejected`, and `call:ended` do not verify `uid` is an invited/active participant. `call:rejected` never deletes the session from `activeCalls`. `call:signal` doesn't validate `isValidObjectId(targetUserId)` or session membership. `disconnect` never cleans up `activeCalls` or stale `ringing`/`active` `Call` records.

---

### D. End-to-End Encryption (`P2`)

- [x] **E2EE-01: Key rotation breaks decryption of all historical messages**
  - **Where:** `frontend/src/utils/cryptoE2EE.js:42-62,124-131` (`generateAndStoreKeyPair`, `decryptFromPeer`); `frontend/src/components/chat/ChatView.jsx:115-119`
  - **Issue:** `decryptFromPeer` uses `peerPublicJwk || envelope.senderPublicJwk`; since `ChatView` passes the peer's latest `e2eePublicKey`, rotating keys breaks decryption of all prior messages even though `envelope.senderPublicJwk` was stored. Rotating local keys also overwrites `localStorage` without retaining previous key pairs.

- [x] **E2EE-02: Deleted E2EE messages still render decrypted plaintext**
  - **Where:** `backend/controllers/messageController.js:285-289` (`deleteMessage`); `frontend/src/components/chat/ChatView.jsx:525-526`
  - **Issue:** `deleteMessage` leaves `encrypted: true` and `ciphertext` intact, so `ChatView` prefers `decryptedMap[msg.id]` and continues rendering deleted secret text.

- [x] **E2EE-03: E2EE toggle silently falls back to plaintext if peer lacks a public key**
  - **Where:** `frontend/src/pages/PersonalConversationsPage.jsx:61-83`; `frontend/src/components/chat/ChatView.jsx:265-278`
  - **Issue:** `handleToggleE2EE` only checks `hasLocalKeyPair(user.id)`. If the peer has no `e2eePublicKey`, `ChatView` displays the `E2EE` badge in the header while silently sending unencrypted messages.

- [x] **E2EE-04: Pinned E2EE messages show placeholder text in `RightPanel`**
  - **Where:** `frontend/src/components/layout/RightPanel.jsx:473`
  - **Issue:** Renders `pm.content` (`🔒 [End-to-End Encrypted Message]`) instead of decrypted plaintext.

---

### E. Backend Validation, Error Handling & Race Conditions (`P2`)

- [x] **BE-01: Double HTML-encoding & message search mismatch**
  - **Where:** `backend/utils/sanitize.js:5-12` (`sanitizeString`); `backend/controllers/messageController.js:100,107,307` (`getMessages`, `toggleReaction`)
  - **Issue:** `sanitizeString` converts `<`/`>` to `&lt;`/`&gt;`, which React escapes again when rendering names/titles/descriptions. `getMessages` sanitizes `q` with `sanitizeString` while messages store raw `<`/`>` via `sanitizeMessageText`, breaking searches with `<`/`>`. `toggleReaction` passes `emoji` through `sanitizeString(..., 16)`, risking split surrogate pairs/multi-codepoint emojis.

- [x] **BE-02: Mongoose/MongoDB errors return HTTP 500 instead of 400/409**
  - **Where:** `backend/middleware/errorHandler.js:7-21`; `backend/models/schemaHelpers.js:21-23`; `backend/config/env.js:5,11,13-14`
  - **Issue:** `errorHandler` does not map Mongoose `ValidationError`, `CastError`, or MongoDB `E11000` duplicate-key errors to 400/409, and hardcodes `'25 MB'` instead of `config.maxFileSizeBytes`. `isValidObjectId` uses `mongoose.Types.ObjectId.isValid(id)` (returns `true` for any 12-char string or integer). `env.js` `parseInt` calls lack `NaN` fallbacks.

- [x] **BE-03: Empty sanitized strings, invalid dates & unguarded member lookups cause 500s** _(Fixed — `applyProfileFields` returns 400 for a blank name, channel `writeRoles` are filtered to known roles, bad or past `expiresAt` is rejected and NaN day counts default, and `transferOwnership` returns 409 when the Owner member row is missing.)_
  - **Where:** `backend/controllers/authController.js:115` (`setupProfile`); `backend/controllers/channelController.js:37-40,70-81`; `backend/controllers/teamController.js:115,200-206`; `backend/controllers/groupController.js:117`; `backend/controllers/invitationController.js:97-102`
  - **Issue:** Whitespace/special-char names sanitize to `''` and trigger `ValidationError` (500). `writeRoles` is not validated against valid role names. `createInvitation` allows `Invalid Date`/`NaN`. `transferOwnership` doesn't guard `currentOwnerMember` before mutating `.role`.

- [x] **BE-04: Read-modify-write race conditions** _(Fixed — keyed `withLock` serialises DM find-or-create, invitation accepts and per-team channel deletes; unread counters use `$inc` and reactions/pins use `$pull`/`$addToSet`. `messageRoutes` also matches `dm|group|channel`, so `/:id/reactions` and `/:id/pin` could not be reached before.)_
  - **Where:** `backend/controllers/conversationController.js:45-58` (`startOrGetConversation`), `backend/controllers/invitationController.js:167-194` (`acceptInvitation`), `backend/controllers/channelController.js:100-106` (`deleteChannel`), `backend/controllers/messageController.js:153,176,310-321,340-346`
  - **Issue:** Concurrent requests can create duplicate DM documents, exceed invitation `maxUses`, delete the last channel in a team, or clobber `unreadCounts`/`reactions`/`pinnedMessageIds`.

- [x] **BE-05: Membership cleanup & notification consistency gaps** _(Fixed — group add sends a notification, group and team removal validate the id and membership, leaving members lose `mutedBy`/`unreadCounts` and an empty group is deleted, `toggleE2EE` emits `conversation:updated` to the peer, and the encrypted notification body already used the lock text.)_
  - **Where:** `backend/controllers/groupController.js:129-180`; `backend/controllers/teamController.js:162-186`; `backend/controllers/conversationController.js:76-88`; `backend/controllers/messageController.js:188,215`
  - **Issue:** `groupController.addMember` creates no `Notification`; `groupController.removeMember` and `teamController.removeMember` don't validate `isValidObjectId` or check membership before saving (and `groupController.removeMember` leaves `mutedBy`/`unreadCounts`/0-member groups behind); `toggleE2EE` doesn't notify the DM peer over sockets; encrypted group/channel messages show `"Sent an attachment"` in notification bodies instead of `"🔒 Encrypted message"`.

- [x] **BE-06: `notificationsEnabled` setting is never enforced**
  - **Where:** `backend/models/User.js:34`; `backend/controllers/messageController.js:154-221`; `frontend/src/context/SocketContext.jsx:249-253`; `frontend/src/pages/UserSettingsPage.jsx:150-155`
  - **Issue:** Toggling `notificationsEnabled` off has no effect on notification creation or toast/alert delivery.

---

### F. Frontend UI, Forms, Media & Routing (`P2`)

- [x] **FE-01: Base64 avatar truncation corrupts uploaded images**
  - **Where:** `frontend/src/pages/ProfileSetupPage.jsx:22-28`; `frontend/src/pages/UserSettingsPage.jsx:30-36`; `backend/controllers/authController.js:122`; `backend/controllers/userController.js:73`
  - **Issue:** Client reads any image file via `readAsDataURL` with no size/dimension limit; backend truncates `avatar` at 200,000 characters, corrupting images > ~145 KB.

- [x] **FE-02: Admin role `<select>` displays wrong role in `TeamMembersPage`**
  - **Where:** `frontend/src/pages/TeamMembersPage.jsx:114,141-150`
  - **Issue:** For an `Admin` viewing another `Admin`, `canEditRole` is `true`, while `<option value="Admin">` only renders for `isOwner`, so `<select value={entry.role}>` falls back to displaying `"Moderator"`.

- [x] **FE-03: `ChatView` leaks composer/typing state across threads & exposes unauthorized Delete button**
  - **Where:** `frontend/src/components/chat/ChatView.jsx:99-105,148-157,203-211,349,646-701,734-756`
  - **Issue:** Thread changes do not reset `draft`, `pendingAttachments`, `recorderOpen`, `decryptedMap`, or `typingTimeoutRef.current`. `onReceive` appends messages while search is active. `replyTo` and `editingMsg` don't clear each other. Delete button renders for all messages (causing 403s). `onDragLeave` flickers over child elements. Reaction `EmojiPicker` is inside `opacity-0 group-hover:opacity-100`.

- [x] **FE-04: `VoiceNote` & `VoiceInboxPage` playback/panel bugs**
  - **Where:** `frontend/src/components/chat/VoiceNote.jsx:26-28,46-48`; `frontend/src/pages/VoiceInboxPage.jsx:51-53,81-84`
  - **Issue:** `VoiceNote` sets `playing = true` before `audio.play()` resolves and doesn't reset `duration`/`listened` on `attachment` change. `VoiceInboxPage` doesn't clear `RightPanel` (`setRightPanelContext(null)`) and shows an error toast on `AbortError` when switching tracks.

- [x] **FE-05: Stale `TeamWorkspacePage` / `RightPanel`, stuck loading states & search race**
  - **Where:** `frontend/src/pages/TeamWorkspacePage.jsx:25,43,234`; `frontend/src/pages/TextChannelPage.jsx:17-19`; `frontend/src/pages/VoiceChannelPage.jsx:63-65`; `frontend/src/pages/PersonalConversationsPage.jsx:28-49`; `frontend/src/pages/GroupConversationsPage.jsx:19-33`; `frontend/src/components/layout/RightPanel.jsx:31`; `frontend/src/context/WorkspaceContext.jsx:23-28`
  - **Issue:** `TeamWorkspacePage` prefers local `team` over `WorkspaceContext.teams` (ignoring live socket updates) and passes `editingChannel.description` (`undefined` risk) to `<textarea>`. Swallowed `.catch(() => {})` leaves invalid `/teams/:id`, `/channels/:id`, `/voice/:id` stuck on `"Loading..."` and invalid DM/group IDs rendering the directory under the bad URL. `PersonalConversationsPage` user search is un-debounced and un-cancellable. `RightPanel` doesn't reset `addingMember` across groups. `WorkspaceContext` doesn't clear `activeTeamId`/`rightPanelContext` on logout.

- [x] **FE-06: `TeamInvitationsPage` clipboard & status label**
  - **Where:** `frontend/src/pages/TeamInvitationsPage.jsx:86-92,241`
  - **Issue:** `navigator.clipboard.writeText(url)` isn't awaited or caught (shows false `"Copied"` toast on failure); status badge shows `'pending'` instead of `'Limit reached'` when `inv.limitReached && !inv.isExpired`.

- [x] **FE-07: Routing, unread notification counter & preview text bugs**
  - **Where:** `frontend/src/App.jsx:43-47`; `frontend/src/context/SocketContext.jsx:674-682`; `frontend/src/components/landing/Sections.jsx:793-806`; `frontend/src/components/layout/AppLayout.jsx:442`; `frontend/src/pages/PersonalConversationsPage.jsx:204`; `frontend/src/pages/DashboardPage.jsx:199`
  - **Issue:** `LandingRoute` ignores `loading` (flashes landing page to logged-in users). `markNotificationRead` decrements `unreadNotifications` even on already-read items. `ClosingSection` uses `<a href="/register">`/`/login` instead of `<Link>`, causing full reloads. Attachment-only DM previews show `"No messages yet"`/`"Start chatting"`.

---

## Part 2: Redundancies & Dead Code

### A. Duplicate Backend Logic
- [x] **RED-BE-01:** `escapeRegex` duplicated in `backend/controllers/messageController.js:15-17` and `backend/controllers/userController.js:7-9`.
- [x] **RED-BE-02:** Initials extraction duplicated in `backend/controllers/authController.js:11-20`, `backend/controllers/groupController.js:63-68`, and `backend/controllers/teamController.js:61-66` (should live in `backend/utils/avatar.js`). _(Fixed — `getInitials()` from `backend/utils/avatar.js`.)_
- [x] **RED-BE-03:** JWT verification + user lookup + `revokedSessions` check duplicated between `requireAuth` and `authenticateSocket` in `backend/middleware/auth.js:20-79`. _(Already shared — `requireAuth` and `authenticateSocket` both call `verifyAuthToken`.)_
- [x] **RED-BE-04:** `Channel.findById` + `io.to('team:...').emit('voice:participants', ...)` block repeated 3 times in `backend/sockets/socketHandler.js:119-159`. _(Fixed — one `broadcastVoiceParticipants()` helper.)_
- [x] **RED-BE-05:** `socket.on('message:send')` (`backend/sockets/socketHandler.js:161-205`) duplicates `messageController.sendMessage` (`backend/controllers/messageController.js:117-239`) with incomplete logic and is unused by the frontend.
- [x] **RED-BE-06:** `setupProfile` (`backend/controllers/authController.js:114-128`) and `updateProfile` (`backend/controllers/userController.js:37-83`) duplicate profile field sanitization. _(Fixed — shared `applyProfileFields()` in `backend/utils/profile.js`.)_

### B. Duplicate Frontend Logic & Components
- [x] **RED-FE-01:** Download anchor trigger duplicated in `frontend/src/components/common/AttachmentPreview.jsx:43-52` and `frontend/src/components/chat/VoiceNote.jsx:87-94`.
- [x] **RED-FE-02:** Playback speed cycling/persistence duplicated in `frontend/src/components/chat/VoiceNote.jsx:27,33-35,81-85` and `frontend/src/pages/VoiceInboxPage.jsx:31,55-57,139-143`. _(Fixed — `useVoiceSpeed` hook used by both players.)_
- [x] **RED-FE-03:** Audio RMS analyser loop duplicated in `frontend/src/context/SocketContext.jsx:527-547` and `frontend/src/hooks/useVoiceRecorder.js:201-219`. _(Fixed — shared `createLevelMeter()` in `frontend/src/utils/audioLevel.js`.)_
- [x] **RED-FE-04:** Mic mute + `voice:mute` emit duplicated in `toggleMic` and `setMicTransmitting` (`frontend/src/context/SocketContext.jsx:445-478`). _(Fixed — one `applyMicState()` used by `toggleMic` and `setMicTransmitting`.)_
- [x] **RED-FE-05:** Avatar `FileReader.readAsDataURL` handler duplicated in `frontend/src/pages/ProfileSetupPage.jsx:22-28` and `frontend/src/pages/UserSettingsPage.jsx:30-36`. _(Already shared — `readAvatarFile()` in `frontend/src/utils/avatar.js`.)_
- [x] **RED-FE-06:** E2EE keypair generation + `updateProfile({ e2eePublicKey })` duplicated in `frontend/src/pages/PersonalConversationsPage.jsx:64-67` and `frontend/src/pages/SecuritySettingsPage.jsx:40-41`. _(Fixed — `publishNewKeyPair()` / `ensureE2EEKeyPair()`.)_
- [x] **RED-FE-07:** Identical local `Avatar` helper defined in both `frontend/src/components/landing/ProductDemo.jsx:105-114` and `frontend/src/components/landing/Sections.jsx:95-104`. _(Fixed — `frontend/src/components/landing/LandingAvatar.jsx`.)_

### C. Redundant Requests, DB Queries & Re-renders
- [x] **RED-PERF-01:** Opening a DM or group fires `POST .../read` + `refreshAll()` (re-fetching `/conversations`, `/groups`, and `/teams`) in `PersonalConversationsPage.jsx:41-48` / `GroupConversationsPage.jsx:25-32` AND `socket.emit('message:read')` in `ChatView.jsx:146`. _(Fixed — `refreshAll()` removed from both open handlers; the `message:read` socket event clears the counter.)_
- [x] **RED-PERF-02:** `AppLayout.jsx:71-86` re-fetches `GET /voice/inbox?limit=50` on every `location.pathname` change just to compute `voiceUnheard` (and goes stale when listening in place). _(Fixed — the badge refreshes on the `kord:voice-inbox-changed` event, not on every path change.)_
- [x] **RED-PERF-03:** Context `value` objects are unmemoized in `SocketContext.jsx:696`, `WorkspaceContext.jsx:158`, and `AuthContext.jsx:97` (causing full consumer re-renders every 1s during active calls via `callSeconds`). _(Fixed — memoized values in `AuthContext`, `WorkspaceContext` and `SocketContext`.)_
- [x] **RED-PERF-04:** `voiceController.getVoiceInbox` (`backend/controllers/voiceController.js:85-96`) re-runs `canAccessTarget()` per target after already scoping the `Message.find` query to the user's memberships. _(Fixed — the per-target `canAccessTarget()` loop is gone; the query alone scopes the inbox.)_
- [x] **RED-PERF-05:** `socketHandler.js:64,73` queries `Channel.findById` twice during `channel:join`, and `voice:mute`/`voice:speaking`/`voice:hand` re-query `Channel.findById` on every event just for `teamId`. _(Fixed — `channel:join` uses the access result, and each channel `teamId` is cached for later voice events.)_
- [x] **RED-PERF-06:** N+1 queries in `hydrateConversation` (`conversationController.js:7-23`), `hydrateGroup` (`groupController.js:11-27`), and `hydrateTeam` (`teamController.js:12-35`); `getMessages` (`messageController.js:112`) loads entire thread history with no limit/pagination. _(Fixed — batched `hydrateConversations`/`hydrateGroups`/`hydrateTeams`; messages return the newest 300 with a `before` cursor.)_
- [x] **RED-PERF-07:** Redundant Mongoose `unique: true` + `index: true` on `User.js:10-23` (`username`, `email`) and `Invitation.js:20` (`token`). _(Not needed — `User.username`, `User.email` and `Invitation.token` each use `unique: true`, which already creates their single-field index; no `index: true` remains on them.)_

### D. Unused Code, Exports, Dependencies & Styles
- [x] **RED-DEAD-01:** Unused npm dependency `"uuid": "^11.0.3"` in `backend/package.json:21`. _(Fixed — `uuid` removed from `package.json` and the lock file.)_
- [x] **RED-DEAD-02:** Unused imports: `Conversation` in `backend/controllers/messageController.js:4`; `MessageSquare` in `frontend/src/components/layout/AppLayout.jsx:4`. _(Removed — both imports were dropped; `Conversation` came back later only because BE-04 uses it.)_
- [x] **RED-DEAD-03:** Unreachable guard `if (!user)` in `InvitationAcceptPage.jsx:50-53` (`handleReject` button only renders when `user` is truthy). _(Fixed — unreachable guard removed.)_
- [x] **RED-DEAD-04:** Unused exports: `getIO` & `isUserOnline` (`backend/services/realtime.js:12,34`), `ALLOWED_EXTENSIONS` (`backend/middleware/upload.js:73`), `MAX_VOICE_DURATION_MS` & `MAX_PEAKS` (`backend/utils/voice.js:28-29`), `ROLE_WEIGHT` (`backend/services/permissions.js:82`), `ListSkeleton` (`frontend/src/components/common/Skeleton.jsx:19-33`), `VOICE_SPEEDS`/`VOICE_BAR_COUNT`/`fallbackPeaks` (`frontend/src/utils/voice.js:1-2,60`), `computeKeyFingerprint` (`frontend/src/utils/cryptoE2EE.js:64`), `getFileIcon` (`frontend/src/components/common/AttachmentPreview.jsx:17`). _(Fixed — unused exports removed (`getIO`, `isUserOnline`, `ListSkeleton`, `computeKeyFingerprint`, `getFileIcon`, voice constants); the rest are internal consts, never exported.)_
- [x] **RED-DEAD-05:** Unconsumed context fields: `setUser` (`AuthContext.jsx:99`), `loadingWorkspace`/`setConversations`/`setGroups`/`setTeams` (`WorkspaceContext.jsx:16,160-167`), `fetchNotifications`/`activeVoiceChannel.muted` (`SocketContext.jsx:27,703`). _(Fixed — unused fields removed from the context values.)_
- [x] **RED-DEAD-06:** Unused CSS/Tailwind tokens: `.kord-divider` (`frontend/src/index.css:75-77`) and `shadow-glass` (`frontend/tailwind.config.js:51-53`). _(Fixed — `.kord-divider` and `shadow-glass` removed.)_
- [x] **RED-DEAD-07:** Unwired backend endpoints/events: `POST /api/calls` & `GET /api/calls/:id` (`backend/routes/callRoutes.js:7-8`), `message:send`, `call:created`, `user:updated`, `team:removed`, `invitation:received`. _(Fixed — `POST /api/calls`, `GET /api/calls/:id` and the `call:created` emit removed; the other events now have listeners.)_
