# Kord — Unified Team Communication & Collaboration Platform

Kord combines **1:1 personal messaging**, **group conversations**, **team workspaces with role-based channels**, **collaborator invitation links**, **file sharing**, and **WebRTC audio/video calling** into a modern, dark-first SaaS web application backed by **MongoDB + Mongoose**, **Express**, **Socket.IO**, and **React**.

**Links:** [Live app](https://kord-o2vl.onrender.com) · [Source on GitHub](https://github.com/K4R4N18/kord) · [Render blueprint](https://dashboard.render.com/blueprints/exs-dcfocvnb9ufs73ce2aeg) · [Deploy guide](#deploy-one-service-one-url) · [MongoDB setup](#mongodb-setup--configuration)

The free instance sleeps without traffic, so the first page load can take up to a minute.

---

## Project Structure

```text
kord/
├── backend/
│   ├── config/          # Environment variables & MongoDB Mongoose connection (db.js)
│   ├── controllers/     # REST CRUD handlers for auth, users, DMs, groups, teams, channels, files, notifications, calls
│   ├── middleware/      # JWT auth, Helmet/rate-limiting, Multer file upload validation, error handlers
│   ├── models/          # Mongoose schemas (User, Conversation, Message, Group, Team, Channel, Invitation, Attachment, Notification, Call)
│   ├── routes/          # Modular Express route definitions (/api/*)
│   ├── services/        # RBAC/participant permission checks & real-time emitter bridge
│   ├── sockets/         # Socket.IO real-time messaging, presence, voice rooms & WebRTC signaling
│   ├── uploads/         # Local fallback storage for uploads (S3-compatible storage optional)
│   ├── utils/           # Cryptographic token generators, input sanitization, asyncHandler, avatar generator
│   ├── .env.example
│   ├── index.js
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/  # Reusable UI components (Avatar, EmojiPicker, AttachmentPreview, ChatView, AppLayout, RightPanel)
│   │   ├── context/     # AuthContext, SocketContext (WebRTC + Socket.IO), WorkspaceContext, ToastContext
│   │   ├── pages/       # All 18 application pages (Auth, Dashboard, DMs, Groups, Teams, Channels, Calls, Settings)
│   │   ├── utils/       # API/XHR upload client, formatters, Web Crypto ECDH/AES-GCM E2EE module
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .env.example
│   ├── tailwind.config.js
│   ├── vite.config.js
│   └── package.json
└── README.md
```

---

## MongoDB Setup & Configuration

Kord uses **MongoDB** via **Mongoose** for all persistent data across users, conversations, messages, groups, teams, channels, invitations, attachment metadata, notifications, and call records.

1. Create a MongoDB Atlas cluster (or run a local MongoDB instance).
2. Configure `backend/.env` based on `backend/.env.example`:

```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/kord?retryWrites=true&w=majority
JWT_SECRET=replace_with_a_strong_64_char_random_secret
JWT_EXPIRES_IN=7d
MAX_FILE_SIZE_MB=25
UPLOAD_DIR=uploads
# local (default) stores uploads on disk. Set s3 to keep uploads and voice notes
# in a persistent S3-compatible bucket (Cloudflare R2, AWS S3, Backblaze B2, MinIO).
STORAGE_PROVIDER=local
# S3_BUCKET=kord-uploads
# S3_REGION=auto
# S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
# S3_ACCESS_KEY_ID=
# S3_SECRET_ACCESS_KEY=
# S3_FORCE_PATH_STYLE=false
# S3_KEY_PREFIX=uploads
# Optional: password reset email (Resend). Without it the link goes to the server log.
RESEND_API_KEY=
MAIL_FROM=Kord <onboarding@resend.dev>
```

3. Configure `frontend/.env` based on `frontend/.env.example`:

```env
VITE_API_URL=http://localhost:5000/api
VITE_SOCKET_URL=http://localhost:5000
```

---

## Installation & Running Locally

### 1. Install Dependencies

```bash
# Backend
cd backend
npm install

# Frontend
cd ../frontend
npm install
```

### 2. Start Both Development Servers

Open two terminals:

**Terminal 1 — Backend (Express + Socket.IO + MongoDB on `http://localhost:5000`):**
```bash
cd backend
npm run dev
```

**Terminal 2 — Frontend (React + Vite on `http://localhost:5173`):**
```bash
cd frontend
npm run dev
```

Open **http://localhost:5173** in your browser and register your first user account to start creating direct chats, groups, team workspaces, channels, and invitation links. All data persists across server restarts in MongoDB.

---

## Deploy (one service, one URL)

In production the backend also serves the built React app, so the API, Socket.IO and the UI share one origin. `render.yaml` describes this setup for Render.

1. Push the repo to GitHub.
2. On Render open **Blueprints → New Blueprint Instance**, pick the repo, and approve `render.yaml`.
3. Set `MONGO_URI` to your MongoDB Atlas connection string when Render asks. `JWT_SECRET` is generated.
4. Wait for the build. Health check: `https://<your-service>.onrender.com/api/health`.

Notes:

- On the free plan Render resets the filesystem on each deploy and restart, so local uploads and voice notes live only until then. To keep them, create a bucket on any S3-compatible provider (Cloudflare R2, AWS S3, Backblaze B2, MinIO), keep it private, and set `STORAGE_PROVIDER=s3` plus the `S3_*` variables from `backend/.env.example` in the Render dashboard. The backend streams `/uploads/:filename` and authenticated downloads from the bucket, so existing `/uploads/...` URLs keep working. Existing files that are still on the local disk stay readable as a fallback. Alternatively, move to a paid instance and add a disk (`mountPath: /var/data`) plus `UPLOAD_DIR=/var/data/uploads`; the commented block in `render.yaml` shows it.
- `CLIENT_URL` can stay unset on Render: `RENDER_EXTERNAL_URL` is used as the CORS origin.
- Password reset emails need `RESEND_API_KEY` (from resend.com) and, for any address other than your own, a verified domain in `MAIL_FROM`. Without the key the reset link is written to the server log, and in local development the page also shows the link.
- The free plan stops the service after 15 minutes without traffic, and the first request after that is slow.

If a deploy fails while it starts with `Could not connect to MongoDB`:

- `querySrv EBADNAME _mongodb._tcp.cluster.mongodb.net` means the `MONGO_URI` value is a placeholder. Copy the full string from `backend/.env` or from Atlas (**Connect → Drivers**). The host must look like `cluster0.xxxxx.mongodb.net`.
- `ENOTFOUND` or a timeout means Atlas blocks the address. In Atlas open **Network Access** and add `0.0.0.0/0`.

To check a production build locally:

```bash
cd frontend && npm run build
cd ../backend && NODE_ENV=production JWT_SECRET=local_test_secret PORT=5000 node index.js
# open http://localhost:5000
```

---

## Implemented Features & Pages

1. **Authentication & Profile Setup**: Register (`/register`), Login (`/login`), User Profile Setup (`/setup-profile`), User Settings (`/app/settings`), Logout with JWT session revocation.
2. **Personal Messaging (`/app/dm`)**: User directory search, real-time 1:1 messaging, read receipts (`sent`, `delivered`, `read`), typing indicators, replies, edits, deletes, reactions, pins, message search, unread counters, and optional client-side E2EE.
3. **Group Messaging (`/app/groups`)**: Create groups, group description & avatar, add/remove participants, promote/demote admins, mute notifications, dedicated collapsible Group Info panel.
4. **Team Workspaces & Invitations (`/app/teams/:teamId`)**: Create teams, RBAC roles (`Owner`, `Admin`, `Moderator`, `Member`), transfer ownership, invite users by email/username, generate unique shareable links with expiration & usage limits, revoke invitations, and `/invite/:token` acceptance page.
5. **Text & Voice Channels**: `#general`, `#announcements` (admin-restricted write permissions), `#development`, `#design`, `#random`, `#help`, plus live WebRTC Voice Rooms (`#voice-lounge`) and admin channel CRUD.
6. **WebRTC Audio/Video Calling (`/app/call/:callId`)**: Real `RTCPeerConnection` + Socket.IO signaling for 1:1 & group calls, incoming call modal, mute/camera/screen sharing, device selector, and persistent call history.
7. **File Attachments**: Drag-and-drop & picker uploads via Multer with progress bar, MongoDB attachment metadata persistence, image lightbox, audio playback, PDF modal preview, and authenticated downloads.
8. **Notifications (`/app/notifications`)**: Real-time unread badge, header dropdown, and full Notification Center persisted in MongoDB.

---

## Security & Encryption Architecture

- **Password Security**: `bcryptjs` salted hashing (`cost=10`).
- **Authentication & Session Revocation**: Signed JWTs with per-session IDs (`sid`) checked against `revokedSessions` in MongoDB on logout.
- **Authorization**: Every REST route and Socket.IO room/event validates DM participation, group membership, or workspace role permissions against MongoDB.
- **Input & Upload Protection**: Sanitized inputs, `helmet` security headers, CORS restricted to `CLIENT_URL`, Express rate limiting, and Multer file extension + MIME + 25 MB size enforcement.
- **Optional DM Client-Side Encryption**: Users can generate an **ECDH P-256** key pair in the browser (`window.crypto.subtle`) via **Privacy & Security Settings** (`/app/settings/security`) and toggle E2EE inside 1:1 DMs. Private keys remain strictly in `localStorage` and messages are encrypted with **AES-256-GCM** before leaving the client. Standard channels, group chats, and unencrypted DMs use transport/session security so server search and history work cleanly; full Signal Protocol (X3DH + Double Ratchet) forward secrecy can be layered onto the key-exchange architecture for multi-device production sync.
