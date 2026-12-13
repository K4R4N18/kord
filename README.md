# Kord — Unified Team Communication & Collaboration Platform

Kord combines **1:1 personal messaging**, **group conversations**, **team workspaces with role-based channels**, **collaborator invitation links**, **file sharing**, and **WebRTC audio/video calling** into a modern, dark-first SaaS web application backed by **MongoDB + Mongoose**, **Express**, **Socket.IO**, and **React**.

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
│   ├── uploads/         # Local disk storage for uploaded attachments (metadata stored in MongoDB)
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
