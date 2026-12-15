import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Send,
  Mic,
  Paperclip,
  Smile,
  Search,
  Phone,
  Video,
  PanelRightOpen,
  PanelRightClose,
  Reply,
  Pin,
  Pencil,
  Trash2,
  Check,
  CheckCheck,
  Lock,
  Unlock,
  X,
  UploadCloud,
  Hash,
  ClipboardCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../utils/api';
import { formatDuration, formatTime, toDateTimeLocalInput } from '../../utils/format';
import { decryptFromPeer, encryptForPeer, hasLocalKeyPair } from '../../utils/cryptoE2EE';
import Avatar from '../common/Avatar';
import EmojiPicker from '../common/EmojiPicker';
import AttachmentPreview from '../common/AttachmentPreview';
import VoiceRecorder from './VoiceRecorder';
import CommitmentCard from './CommitmentCard';
import CommitmentModal from './CommitmentModal';
import CommitmentsPanel from './CommitmentsPanel';
import { MessageSkeleton } from '../common/Skeleton';

// Replace one commitment by id, or prepend it when it is new.
function upsertCommitment(list, commitment) {
  if (!commitment?.id) return list;
  return list.some((c) => c.id === commitment.id)
    ? list.map((c) => (c.id === commitment.id ? commitment : c))
    : [commitment, ...list];
}

// Default deadline: one day from now, rounded down to the hour.
function defaultCommitmentDue() {
  const date = new Date(Date.now() + 24 * 60 * 60 * 1000);
  date.setMinutes(0, 0, 0);
  return date;
}

export default function ChatView({
  targetType,
  targetId,
  title,
  subtitle,
  avatar,
  status,
  entity,
  team,
  canPost = true,
  readOnlyReason = '',
  pinnedIds = [],
  onStartCall,
  onToggleE2EE,
  onRefreshEntity,
}) {
  const { user } = useAuth();
  const { socket, typingMap, presenceMap } = useSocket();
  const { rightPanelOpen, setRightPanelOpen, setRightPanelContext } = useWorkspace();
  const { addToast, confirm } = useToast();

  const [messages, setMessages] = useState([]);
  const [decryptedMap, setDecryptedMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [editingMsg, setEditingMsg] = useState(null);
  const [emojiAnchor, setEmojiAnchor] = useState(null);
  const [reactionPicker, setReactionPicker] = useState(null);
  const [pendingAttachments, setPendingAttachments] = useState([]);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [localPinnedIds, setLocalPinnedIds] = useState(pinnedIds);
  const [recorderOpen, setRecorderOpen] = useState(false);

  const [searchParams, setSearchParams] = useSearchParams();
  const focusMessageId = searchParams.get('message');
  const [commitments, setCommitments] = useState([]);
  const [commitmentsOpen, setCommitmentsOpen] = useState(false);
  const [commitmentModal, setCommitmentModal] = useState(null);
  const [commitmentForm, setCommitmentForm] = useState({ title: '', assigneeId: '', dueAt: '' });
  const [savingCommitment, setSavingCommitment] = useState(false);
  const [highlightMessageId, setHighlightMessageId] = useState(null);
  const [now, setNow] = useState(() => Date.now());

  const bottomRef = useRef(null);
  const fileInputRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const searchActiveRef = useRef(false);
  const highlightTimerRef = useRef(null);
  const loadedTargetRef = useRef('');

  useEffect(() => {
    searchActiveRef.current = Boolean(searchOpen && searchQuery.trim());
  }, [searchOpen, searchQuery]);

  useEffect(() => {
    setLocalPinnedIds(pinnedIds || []);
  }, [pinnedIds]);

  const fetchMessages = useCallback(
    async (query = '') => {
      if (!targetType || !targetId) return;
      setLoading(true);
      try {
        const qs = query ? `?q=${encodeURIComponent(query)}` : '';
        const res = await api.get(`/messages/${targetType}/${targetId}${qs}`);
        setMessages(res.messages || []);
        loadedTargetRef.current = `${targetType}:${targetId}`;
      } catch (err) {
        addToast(err.message || 'Failed to load messages', 'error');
      } finally {
        setLoading(false);
      }
    },
    [targetType, targetId, addToast]
  );

  const fetchCommitments = useCallback(async () => {
    if (!targetType || !targetId) return;
    try {
      const res = await api.get(`/commitments?targetType=${targetType}&targetId=${targetId}`);
      setCommitments(res.commitments || []);
    } catch {
      // The chat still works when the commitment list cannot load.
    }
  }, [targetType, targetId]);

  const highlightAndScroll = useCallback((messageId) => {
    clearTimeout(highlightTimerRef.current);
    setHighlightMessageId(messageId);
    const el = document.getElementById(`message-${messageId}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    highlightTimerRef.current = setTimeout(() => setHighlightMessageId(null), 3000);
  }, []);

  // Every thread starts clean: drafts, attachments and decrypted text are per-thread.
  useEffect(() => {
    clearTimeout(typingTimeoutRef.current);
    fetchMessages();
    fetchCommitments();
    setReplyTo(null);
    setEditingMsg(null);
    setSearchOpen(false);
    setSearchQuery('');
    setDraft('');
    setPendingAttachments([]);
    setRecorderOpen(false);
    setEmojiAnchor(null);
    setReactionPicker(null);
    setDecryptedMap({});
    setCommitments([]);
    setCommitmentsOpen(false);
    setCommitmentModal(null);
    setHighlightMessageId(null);
  }, [fetchMessages, fetchCommitments]);

  // Decrypt any E2EE messages if local key pair exists
  useEffect(() => {
    if (targetType !== 'dm' || !user?.id || !hasLocalKeyPair(user.id)) return;
    const encryptedMsgs = messages.filter((m) => m.encrypted && m.ciphertext && !decryptedMap[m.id]);
    if (!encryptedMsgs.length) return;

    (async () => {
      const updates = {};
      for (const m of encryptedMsgs) {
        const peerPub =
          m.senderId === user.id ? entity?.peer?.e2eePublicKey : m.sender?.e2eePublicKey;
        const plain = await decryptFromPeer(user.id, peerPub, m.ciphertext);
        if (plain) updates[m.id] = plain;
      }
      if (Object.keys(updates).length) {
        setDecryptedMap((prev) => ({ ...prev, ...updates }));
      }
    })();
  }, [messages, targetType, user?.id, entity?.peer?.e2eePublicKey, decryptedMap]);

  // Keep right-hand context panel synced
  useEffect(() => {
    setRightPanelContext({
      type: targetType,
      title,
      subtitle,
      entity,
      team,
      messages,
      pinnedIds: localPinnedIds,
      onRefresh: onRefreshEntity,
    });
  }, [targetType, title, subtitle, entity, team, messages, localPinnedIds, onRefreshEntity, setRightPanelContext]);

  // Socket room subscription & real-time events
  useEffect(() => {
    if (!socket || !targetType || !targetId) return;

    // DM and group sockets join their rooms once on connect; leaving here would unsubscribe
    // them from later updates, so only channel rooms are joined and left per view.
    const usesChannelRoom = targetType === 'channel';
    if (usesChannelRoom) socket.emit('channel:join', { targetType, targetId, mode: 'text' });
    socket.emit('message:read', { targetType, targetId });

    const onReceive = ({ message }) => {
      // During a search the list holds results only, so live messages are not appended.
      if (searchActiveRef.current) return;
      if (message.targetType === targetType && message.targetId === targetId) {
        setMessages((prev) =>
          prev.some((m) => m.id === message.id) ? prev : [...prev, message]
        );
        if (message.senderId !== user?.id) {
          socket.emit('message:read', { targetType, targetId, messageIds: [message.id] });
        }
      }
    };

    const onUpdated = ({ message }) => {
      if (message.targetType === targetType && message.targetId === targetId) {
        setMessages((prev) => prev.map((m) => (m.id === message.id ? message : m)));
      }
    };

    const onRead = ({ targetType: tt, targetId: tid, userId }) => {
      if (tt === targetType && tid === targetId) {
        setMessages((prev) =>
          prev.map((m) => ({
            ...m,
            readBy: m.readBy?.includes(userId) ? m.readBy : [...(m.readBy || []), userId],
            deliveredTo: m.deliveredTo?.includes(userId)
              ? m.deliveredTo
              : [...(m.deliveredTo || []), userId],
          }))
        );
      }
    };

    const onPinnedUpdated = ({ targetType: tt, targetId: tid, pinnedMessageIds }) => {
      if (tt === targetType && tid === targetId) {
        setLocalPinnedIds(pinnedMessageIds || []);
      }
    };

    const onCommitment = ({ commitment } = {}) => {
      if (
        !commitment ||
        commitment.targetType !== targetType ||
        commitment.targetId !== targetId
      ) {
        return;
      }
      setCommitments((prev) => upsertCommitment(prev, commitment));
    };

    const commitmentEvents = [
      'commitment:created',
      'commitment:updated',
      'commitment:completed',
      'commitment:cancelled',
      'commitment:overdue',
    ];

    socket.on('message:receive', onReceive);
    socket.on('message:updated', onUpdated);
    socket.on('message:read', onRead);
    socket.on('target:pinnedUpdated', onPinnedUpdated);
    commitmentEvents.forEach((eventName) => socket.on(eventName, onCommitment));

    return () => {
      if (usesChannelRoom) socket.emit('channel:leave', { targetType, targetId, mode: 'text' });
      socket.off('message:receive', onReceive);
      socket.off('message:updated', onUpdated);
      socket.off('message:read', onRead);
      socket.off('target:pinnedUpdated', onPinnedUpdated);
      commitmentEvents.forEach((eventName) => socket.off(eventName, onCommitment));
    };
  }, [socket, targetType, targetId, user?.id]);

  // Overdue chips flip on their own when a deadline passes while the chat is open.
  // Only tick while this chat has at least one open commitment.
  useEffect(() => {
    if (!commitments.some((c) => c.status === 'open')) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [commitments]);

  useEffect(() => () => clearTimeout(highlightTimerRef.current), []);

  // A notification or panel link opens the chat with ?message=<id>. Wait for this
  // thread to load, highlight the source message, then remove the query parameter.
  useEffect(() => {
    if (!focusMessageId || loading) return;
    if (loadedTargetRef.current !== `${targetType}:${targetId}`) return;
    const found = messages.some((m) => m.id === focusMessageId);
    if (found) {
      highlightAndScroll(focusMessageId);
    } else {
      addToast('That message is not in the loaded history.', 'info');
    }
    const next = new URLSearchParams(searchParams);
    next.delete('message');
    setSearchParams(next, { replace: true });
  }, [
    focusMessageId,
    loading,
    messages,
    searchParams,
    setSearchParams,
    addToast,
    highlightAndScroll,
    targetType,
    targetId,
  ]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleTyping = (value) => {
    setDraft(value);
    if (!socket || !canPost) return;
    socket.emit('typing:start', { targetType, targetId });
    clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('typing:stop', { targetType, targetId });
    }, 1500);
  };

  const handleUploadFiles = async (fileList, meta) => {
    if (!fileList || fileList.length === 0) return;
    try {
      setUploadProgress(5);
      const res = await api.uploadFiles(fileList, (pct) => setUploadProgress(pct), meta);
      setPendingAttachments((prev) => [...prev, ...(res.files || [])]);
      addToast(meta?.kind === 'voice' ? 'Voice note ready to send.' : 'File ready to send.', 'success');
    } catch (err) {
      addToast(err.message || 'Upload failed', 'error');
    } finally {
      setUploadProgress(null);
    }
  };

  const handleVoiceRecorded = async ({ blob, mimeType, durationMs, peaks }) => {
    setRecorderOpen(false);
    const extension = (mimeType || '').includes('mp4') ? 'm4a' : 'webm';
    const file = new File([blob], `voice-note-${Date.now()}.${extension}`, {
      type: (mimeType || 'audio/webm').split(';')[0],
    });
    await handleUploadFiles([file], { kind: 'voice', durationMs, peaks });
  };

  const handleSend = async (e) => {
    e?.preventDefault();
    if (!canPost) return;

    if (editingMsg) {
      if (!draft.trim()) return;
      try {
        const res = await api.patch(`/messages/${editingMsg.id}`, { content: draft });
        setMessages((prev) => prev.map((m) => (m.id === editingMsg.id ? res.message : m)));
        setEditingMsg(null);
        setDraft('');
      } catch (err) {
        addToast(err.message, 'error');
      }
      return;
    }

    if (!draft.trim() && pendingAttachments.length === 0) return;

    // Never send readable text in a thread that is marked encrypted.
    if (targetType === 'dm' && entity?.e2eeEnabled) {
      if (!entity?.peer?.e2eePublicKey) {
        addToast('The other person has not set up encryption yet. Message not sent.', 'error');
        return;
      }
      if (!hasLocalKeyPair(user.id)) {
        addToast('Enable encryption for this chat to create your local key first.', 'error');
        return;
      }
    }

    try {
      let payload = {
        content: draft.trim(),
        attachments: pendingAttachments,
        replyToId: replyTo?.id || null,
        encrypted: false,
        ciphertext: null,
      };

      // Optional client-side E2EE when enabled for a DM and both peers have keys
      if (
        targetType === 'dm' &&
        entity?.e2eeEnabled &&
        entity?.peer?.e2eePublicKey &&
        hasLocalKeyPair(user.id) &&
        payload.content
      ) {
        const envelope = await encryptForPeer(user.id, entity.peer.e2eePublicKey, payload.content);
        if (envelope) {
          payload.encrypted = true;
          payload.ciphertext = envelope;
          payload.content = '🔒 [End-to-End Encrypted Message]';
        }
      }

      const res = await api.post(`/messages/${targetType}/${targetId}`, payload);
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      if (payload.encrypted) {
        setDecryptedMap((prev) => ({ ...prev, [res.message.id]: draft.trim() }));
      }
      setDraft('');
      setPendingAttachments([]);
      setReplyTo(null);
      setEmojiAnchor(null);
      socket?.emit('typing:stop', { targetType, targetId });
    } catch (err) {
      addToast(err.message || 'Failed to send message', 'error');
    }
  };

  const handleReaction = async (msgId, emoji) => {
    try {
      const res = await api.post(`/messages/${msgId}/reactions`, { emoji });
      setMessages((prev) => prev.map((m) => (m.id === msgId ? res.message : m)));
      setReactionPicker(null);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handlePin = async (msgId) => {
    try {
      const res = await api.post(`/messages/${msgId}/pin`);
      setLocalPinnedIds(res.pinnedMessageIds || []);
      addToast(res.pinned ? 'Message pinned.' : 'Message unpinned.', 'info');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleDelete = async (msg) => {
    const ok = await confirm({
      title: 'Delete message',
      message: 'This will remove the message text and attachments for everyone.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await api.delete(`/messages/${msg.id}`);
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? res.message : m)));
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const openCreateCommitment = (msg) => {
    const readable = decryptedMap[msg.id] || (msg.encrypted ? '' : msg.content) || '';
    setCommitmentModal({ mode: 'create', message: msg });
    setCommitmentForm({
      title: readable.trim().slice(0, 140),
      assigneeId: user?.id || '',
      dueAt: toDateTimeLocalInput(defaultCommitmentDue()),
    });
  };

  const openEditCommitment = (commitment) => {
    setCommitmentModal({ mode: 'edit', commitment });
    setCommitmentForm({
      title: commitment.title || '',
      assigneeId: commitment.assignee?.id || commitment.assigneeId || '',
      dueAt: toDateTimeLocalInput(commitment.dueAt),
    });
  };

  const handleCommitmentSubmit = async (e) => {
    e.preventDefault();
    if (!commitmentModal) return;
    const title = commitmentForm.title.trim();
    if (!title) {
      addToast('Add a short title for the commitment.', 'error');
      return;
    }
    if (!commitmentForm.assigneeId) {
      addToast('Choose an owner for the commitment.', 'error');
      return;
    }
    const due = new Date(commitmentForm.dueAt);
    if (Number.isNaN(due.getTime())) {
      addToast('Choose a valid deadline.', 'error');
      return;
    }

    setSavingCommitment(true);
    try {
      if (commitmentModal.mode === 'create') {
        const res = await api.post(`/messages/${commitmentModal.message.id}/commitments`, {
          title,
          assigneeId: commitmentForm.assigneeId,
          dueAt: due.toISOString(),
        });
        setCommitments((prev) => upsertCommitment(prev, res.commitment));
        addToast('Commitment created.', 'success');
      } else {
        const res = await api.patch(`/commitments/${commitmentModal.commitment.id}`, {
          title,
          assigneeId: commitmentForm.assigneeId,
          dueAt: due.toISOString(),
        });
        setCommitments((prev) => upsertCommitment(prev, res.commitment));
        addToast('Commitment updated.', 'success');
      }
      setCommitmentModal(null);
    } catch (err) {
      addToast(err.message || 'Could not save the commitment.', 'error');
    } finally {
      setSavingCommitment(false);
    }
  };

  const handleCommitmentStatus = async (commitment, status) => {
    if (status === 'cancelled') {
      const ok = await confirm({
        title: 'Cancel commitment',
        message: `Cancel "${commitment.title}"? The card will stay in Closed history.`,
        confirmLabel: 'Cancel commitment',
        danger: true,
      });
      if (!ok) return;
    }
    try {
      const res = await api.patch(`/commitments/${commitment.id}`, { status });
      setCommitments((prev) => upsertCommitment(prev, res.commitment));
      addToast(
        status === 'done' ? 'Commitment completed.' : 'Commitment cancelled.',
        status === 'done' ? 'success' : 'info'
      );
    } catch (err) {
      addToast(err.message || 'Could not update the commitment.', 'error');
    }
  };

  const jumpToMessage = (messageId) => {
    setCommitmentsOpen(false);
    if (!messages.some((m) => m.id === messageId)) {
      addToast('The source message is not in the loaded history.', 'info');
      return;
    }
    setTimeout(() => highlightAndScroll(messageId), 80);
  };

  const activeTypers = Object.entries(typingMap[`${targetType}:${targetId}`] || {})
    .filter(([uid]) => uid !== user?.id)
    .map(([, name]) => name);

  const liveStatus =
    targetType === 'dm' && entity?.peer
      ? presenceMap[entity.peer.id]?.status || entity.peer.status
      : status;

  // Only the author or a moderator may delete, so no button appears where the API returns 403.
  const canModerate =
    targetType === 'channel'
      ? ['Owner', 'Admin', 'Moderator'].includes(team?.myRole)
      : targetType === 'group'
        ? Boolean(entity?.admins?.some((id) => id === user?.id))
        : false;

  // People who can own a commitment in this chat, in one deduplicated list.
  const commitmentMembers = useMemo(() => {
    const map = new Map();
    if (user?.id) map.set(user.id, user);
    if (targetType === 'dm' && entity?.peer?.id) {
      map.set(entity.peer.id, entity.peer);
    } else if (targetType === 'group') {
      (entity?.memberProfiles || []).forEach((member) => {
        if (member?.id) map.set(member.id, member);
      });
    } else if (targetType === 'channel') {
      (team?.members || []).forEach((entry) => {
        const member = entry.user || { id: entry.userId };
        if (member?.id) map.set(member.id, member);
      });
    }
    return Array.from(map.values()).sort((a, b) =>
      String(a.name || '').localeCompare(String(b.name || ''))
    );
  }, [targetType, entity, team, user]);

  // One card under each message: prefer the open commitment, else the newest.
  const commitmentsByMessage = useMemo(() => {
    const map = new Map();
    commitments.forEach((commitment) => {
      const existing = map.get(commitment.messageId);
      if (!existing) {
        map.set(commitment.messageId, commitment);
        return;
      }
      if (commitment.status === 'open' && existing.status !== 'open') {
        map.set(commitment.messageId, commitment);
        return;
      }
      if (
        commitment.status === existing.status &&
        new Date(commitment.createdAt).getTime() > new Date(existing.createdAt).getTime()
      ) {
        map.set(commitment.messageId, commitment);
      }
    });
    return map;
  }, [commitments]);

  const openCommitmentCount = commitments.filter((c) => c.status === 'open').length;

  return (
    <div
      className="relative flex flex-col h-full bg-slate-50 dark:bg-slate-900/40"
      onDragOver={(e) => {
        e.preventDefault();
        if (canPost) setDragging(true);
      }}
      onDragLeave={(e) => {
        // Moving over a child element must not flicker the overlay.
        if (e.currentTarget.contains(e.relatedTarget)) return;
        setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (canPost && e.dataTransfer?.files?.length) {
          handleUploadFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Drag & drop overlay */}
      {dragging && (
        <div className="pointer-events-none absolute inset-0 z-40 m-3 flex flex-col items-center justify-center rounded-md border-2 border-dashed border-brand-500 bg-slate-950/80 text-paper ">
          <UploadCloud className="mb-2 h-12 w-12 text-brand-600 dark:text-brand-400" />
          <p className="text-base font-semibold">Drop files to attach</p>
          <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">Images, audio, PDFs, or documents up to 25 MB</p>
        </div>
      )}

      {/* Header */}
      <header className="h-14 px-4 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950/50  shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {targetType === 'channel' ? (
            <div className="w-9 h-9 rounded-md bg-brand-600/15 text-brand-500 dark:text-brand-400 flex items-center justify-center shrink-0">
              <Hash className="w-5 h-5" />
            </div>
          ) : (
            <Avatar src={avatar} name={title} size="sm" status={liveStatus} />
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {targetType === 'channel' ? `#${title}` : title}
              </h2>
              {targetType === 'dm' && entity?.e2eeEnabled && entity?.peer?.e2eePublicKey && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 text-emerald-800 dark:text-emerald-400 px-2 py-0.5 text-[10px] font-medium">
                  <Lock className="w-2.5 h-2.5" /> E2EE
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {targetType === 'dm' && onToggleE2EE && (
            <button
              type="button"
              onClick={onToggleE2EE}
              className={`p-2 rounded-md border text-xs transition ${
                entity?.e2eeEnabled
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-400'
                  : 'border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title={
                entity?.e2eeEnabled
                  ? 'Disable WebCrypto E2EE for this chat'
                  : 'Enable WebCrypto E2EE for this chat'
              }
            >
              {entity?.e2eeEnabled ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
            </button>
          )}

          {onStartCall && (
            <>
              <button
                type="button"
                onClick={() => onStartCall('audio')}
                className="p-2 rounded-md text-slate-500 hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                title="Start Audio Call"
              >
                <Phone className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onStartCall('video')}
                className="p-2 rounded-md text-slate-500 hover:text-brand-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                title="Start Video Call"
              >
                <Video className="w-4 h-4" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setCommitmentsOpen(true)}
            className="relative inline-flex items-center gap-1 p-2 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            title="Commitments"
          >
            <ClipboardCheck className="w-4 h-4" />
            {openCommitmentCount > 0 && (
              <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-semibold text-white">
                {openCommitmentCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setSearchOpen((s) => !s);
              if (searchOpen) {
                setSearchQuery('');
                fetchMessages('');
              }
            }}
            className={`p-2 rounded-md transition ${
              searchOpen
                ? 'bg-brand-600/15 text-brand-600 dark:text-brand-400'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="Search messages"
          >
            <Search className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setRightPanelOpen((o) => !o)}
            className="hidden xl:inline-flex p-2 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            title={rightPanelOpen ? 'Collapse right panel' : 'Expand right panel'}
          >
            {rightPanelOpen ? (
              <PanelRightClose className="w-4 h-4" />
            ) : (
              <PanelRightOpen className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Message Search Bar */}
      {searchOpen && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            fetchMessages(searchQuery);
          }}
          className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center gap-2"
        >
          <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search message history or attachment names..."
            className="flex-1 bg-transparent text-sm focus:outline-none text-slate-900 dark:text-slate-100"
            autoFocus
          />
          <button type="submit" className="kord-btn-primary text-xs py-1.5 px-3">
            Search
          </button>
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                fetchMessages('');
              }}
              className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-200 px-2"
            >
              Reset
            </button>
          )}
        </form>
      )}

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {loading ? (
          <MessageSkeleton />
        ) : messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-8">
            <div className="w-14 h-14 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center mb-3">
              {targetType === 'channel' ? <Hash className="w-7 h-7" /> : <Smile className="w-7 h-7" />}
            </div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {searchQuery ? 'No matching messages found' : `Welcome to ${title}`}
            </h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-sm">
              {searchQuery
                ? 'Try another keyword or clear the search filter.'
                : 'Send a message or drop a file below to start collaborating in real time.'}
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.senderId === user?.id;
            const isPinned = localPinnedIds.includes(msg.id);
            const displayText =
              !msg.deleted && msg.encrypted && decryptedMap[msg.id]
                ? decryptedMap[msg.id]
                : msg.content;
            const readCount = (msg.readBy || []).length;
            const deliveredCount = (msg.deliveredTo || []).length;
            const commitment = commitmentsByMessage.get(msg.id);
            const hasOpenCommitment = commitment?.status === 'open';

            return (
              <div
                key={msg.id}
                id={`message-${msg.id}`}
                className={`group relative flex items-start gap-3 rounded-md px-3 py-2 transition hover:bg-slate-100/80 dark:hover:bg-slate-800/40 ${
                  isPinned ? 'bg-amber-500/5 border border-amber-500/20' : ''
                } ${
                  highlightMessageId === msg.id ? 'ring-2 ring-brand-500/60 bg-brand-500/[0.07]' : ''
                }`}
              >
                <Avatar
                  src={msg.sender?.avatar}
                  name={msg.sender?.name}
                  size="sm"
                  status={presenceMap[msg.senderId]?.status || msg.sender?.status}
                  className="mt-0.5"
                />

                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {msg.sender?.name || 'Unknown'}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {formatTime(msg.createdAt)}
                    </span>
                    {msg.editedAt && !msg.deleted && (
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 italic">(edited)</span>
                    )}
                    {isPinned && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-700 dark:text-amber-500">
                        <Pin className="w-2.5 h-2.5" /> Pinned
                      </span>
                    )}
                    {msg.encrypted && (
                      <span className="inline-flex items-center gap-1 text-[10px] text-emerald-800 dark:text-emerald-400">
                        <Lock className="w-2.5 h-2.5" /> E2EE
                      </span>
                    )}
                  </div>

                  {/* Reply Reference */}
                  {msg.replyTo && (
                    <div className="mt-1 mb-1.5 border-l-2 border-brand-500 pl-2.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                      <span className="font-medium text-brand-600 dark:text-brand-400">{msg.replyTo.senderName}: </span>
                      {msg.replyTo.content}
                    </div>
                  )}

                  {/* Message Content */}
                  {displayText && (
                    <p
                      className={`mt-0.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                        msg.deleted
                          ? 'italic text-slate-500 dark:text-slate-400'
                          : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {displayText}
                    </p>
                  )}

                  {/* Attachments */}
                  {!msg.deleted && msg.attachments?.length > 0 && (
                    <div className="mt-2 flex flex-col gap-2">
                      {msg.attachments.map((att, idx) => (
                        <AttachmentPreview key={`${att.id || idx}`} attachment={att} />
                      ))}
                    </div>
                  )}

                  {/* Commitment card */}
                  {!msg.deleted && commitment && (
                    <CommitmentCard
                      commitment={commitment}
                      currentUserId={user?.id}
                      now={now}
                      onDone={(item) => handleCommitmentStatus(item, 'done')}
                      onEdit={openEditCommitment}
                      onCancel={(item) => handleCommitmentStatus(item, 'cancelled')}
                    />
                  )}

                  {/* Reactions + Read Receipt row */}
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <div className="flex items-center flex-wrap gap-1.5">
                      {(msg.reactions || []).map((r) => {
                        const reacted = r.userIds?.includes(user?.id);
                        return (
                          <button
                            key={r.emoji}
                            type="button"
                            onClick={() => handleReaction(msg.id, r.emoji)}
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs border transition ${
                              reacted
                                ? 'bg-brand-600/20 border-brand-500/50 text-brand-700 dark:text-brand-300'
                                : 'bg-slate-100 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-500'
                            }`}
                          >
                            <span>{r.emoji}</span>
                            <span className="text-[11px] font-medium">{r.userIds?.length || 1}</span>
                          </button>
                        );
                      })}
                    </div>

                    {isMine && !msg.deleted && targetType === 'dm' && (
                      <span
                        className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-0.5"
                        title={
                          readCount > 1
                            ? 'Read'
                            : deliveredCount > 1
                            ? 'Delivered'
                            : 'Sent'
                        }
                      >
                        {readCount > 1 ? (
                          <CheckCheck className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
                        ) : deliveredCount > 1 ? (
                          <CheckCheck className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                        ) : (
                          <Check className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                        )}
                      </span>
                    )}
                  </div>
                </div>

                {/* Hover Context Actions */}
                {!msg.deleted && (
                  <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition flex items-center gap-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-1 shadow-lg shrink-0">
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) =>
                          setReactionPicker(
                            reactionPicker?.msgId === msg.id
                              ? null
                              : { msgId: msg.id, anchor: e.currentTarget }
                          )
                        }
                        className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-300"
                        title="Add reaction"
                      >
                        <Smile className="w-3.5 h-3.5" />
                      </button>
                      {reactionPicker?.msgId === msg.id && (
                        <EmojiPicker
                          anchorEl={reactionPicker.anchor}
                          onClose={() => setReactionPicker(null)}
                          onSelect={(emoji) => handleReaction(msg.id, emoji)}
                        />
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMsg(null);
                        setReplyTo(msg);
                      }}
                      className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-300"
                      title="Reply"
                    >
                      <Reply className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePin(msg.id)}
                      className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-300"
                      title={isPinned ? 'Unpin message' : 'Pin message'}
                    >
                      <Pin className={`w-3.5 h-3.5 ${isPinned ? 'text-amber-700 dark:text-amber-500' : ''}`} />
                    </button>
                    {!hasOpenCommitment && (
                      <button
                        type="button"
                        onClick={() => openCreateCommitment(msg)}
                        className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-300"
                        title="Make commitment"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {isMine && !msg.encrypted && (
                      <button
                        type="button"
                        onClick={() => {
                          setReplyTo(null);
                          setEditingMsg(msg);
                          setDraft(msg.content);
                        }}
                        className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-300"
                        title="Edit"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {(isMine || canModerate) && (
                      <button
                        type="button"
                        onClick={() => handleDelete(msg)}
                        className="p-1.5 rounded-md hover:bg-rose-500/15 text-slate-500 hover:text-rose-400"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Typing indicator */}
      {activeTypers.length > 0 && (
        <div className="px-5 py-1 text-xs text-brand-600 dark:text-brand-400 flex items-center gap-2">
          <span className="inline-flex gap-0.5">
            <span className="w-1.5 h-1.5 rounded-full bg-brand-400 animate-bounce" />
            <span className="w-1.5 h-1.5 rounded-full bg-brand-400 animate-bounce [animation-delay:0.15s]" />
            <span className="w-1.5 h-1.5 rounded-full bg-brand-400 animate-bounce [animation-delay:0.3s]" />
          </span>
          <span>
            {activeTypers.join(', ')} {activeTypers.length === 1 ? 'is' : 'are'} typing...
          </span>
        </div>
      )}

      {/* Composer */}
      <div className="p-3 sm:p-4 border-t border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-950/60 shrink-0">
        {!canPost ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 px-4 py-3 text-xs text-slate-500 dark:text-slate-400 text-center">
            {readOnlyReason || 'You have read-only access in this channel.'}
          </div>
        ) : (
          <form onSubmit={handleSend} className="space-y-2">
            {/* Reply or Edit Banner */}
            {(replyTo || editingMsg) && (
              <div className="flex items-center justify-between rounded-md bg-brand-500/10 border border-brand-500/20 px-3 py-1.5 text-xs">
                <div className="truncate text-brand-700 dark:text-brand-300">
                  {editingMsg ? (
                    <span>Editing your message</span>
                  ) : (
                    <span>
                      Replying to <strong>{replyTo.sender?.name}</strong>: {replyTo.content}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReplyTo(null);
                    setEditingMsg(null);
                    if (editingMsg) setDraft('');
                  }}
                  className="p-0.5 text-slate-500 dark:text-slate-400 hover:text-slate-100"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Pending Attachments & Upload Progress */}
            {(pendingAttachments.length > 0 || uploadProgress !== null) && (
              <div className="flex flex-wrap items-center gap-2">
                {pendingAttachments.map((att, idx) => (
                  <div
                    key={att.id || idx}
                    className="inline-flex items-center gap-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-xs"
                  >
                    <span className="truncate max-w-[160px]">
                      {att.kind === 'voice'
                        ? `Voice note · ${formatDuration((att.durationMs || 0) / 1000)}`
                        : att.originalName}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setPendingAttachments((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-slate-500 dark:text-slate-400 hover:text-rose-400"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                {uploadProgress !== null && (
                  <div className="flex items-center gap-2 text-xs text-brand-600 dark:text-brand-400">
                    <div className="w-24 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-brand-500 transition-all"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                    <span>{uploadProgress}%</span>
                  </div>
                )}
              </div>
            )}

            {recorderOpen ? (
              <VoiceRecorder
                onComplete={handleVoiceRecorded}
                onCancel={() => setRecorderOpen(false)}
              />
            ) : (
            <div className="relative flex items-center gap-2 rounded-md border border-slate-300 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900 px-3 py-2 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20 transition">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) handleUploadFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="p-1.5 rounded-md text-slate-500 hover:text-brand-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition"
                title="Attach files (or drag & drop)"
              >
                <Paperclip className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setRecorderOpen(true)}
                className="p-1.5 rounded-md text-slate-500 hover:text-rose-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition"
                title="Record a voice note"
              >
                <Mic className="w-4 h-4" />
              </button>

              <input
                type="text"
                value={draft}
                onChange={(e) => handleTyping(e.target.value)}
                placeholder={
                  editingMsg
                    ? 'Update your message...'
                    : `Message ${targetType === 'channel' ? `#${title}` : title}...`
                }
                className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
              />

              <div className="relative">
                <button
                  type="button"
                  onClick={(e) =>
                    setEmojiAnchor(emojiAnchor ? null : e.currentTarget)
                  }
                  className="p-1.5 rounded-md text-slate-500 hover:text-amber-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition"
                  title="Insert emoji"
                >
                  <Smile className="w-4 h-4" />
                </button>
                {emojiAnchor && (
                  <EmojiPicker
                    anchorEl={emojiAnchor}
                    onClose={() => setEmojiAnchor(null)}
                    onSelect={(emoji) => {
                      setDraft((d) => `${d}${emoji}`);
                      setEmojiAnchor(null);
                    }}
                  />
                )}
              </div>

              <button
                type="submit"
                disabled={!draft.trim() && pendingAttachments.length === 0}
                className="inline-flex items-center justify-center rounded-md bg-brand-600 hover:bg-brand-500 disabled:opacity-40 p-2 text-slate-100 transition"
                title="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
            )}
          </form>
        )}
      </div>

      {commitmentModal && (
        <CommitmentModal
          modal={commitmentModal}
          form={commitmentForm}
          setForm={setCommitmentForm}
          members={commitmentMembers}
          currentUserId={user?.id}
          saving={savingCommitment}
          onClose={() => setCommitmentModal(null)}
          onSubmit={handleCommitmentSubmit}
        />
      )}

      {commitmentsOpen && (
        <CommitmentsPanel
          commitments={commitments}
          now={now}
          onClose={() => setCommitmentsOpen(false)}
          onJump={jumpToMessage}
        />
      )}
    </div>
  );
}
