import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Search, MessageSquarePlus, MessageSquare } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../utils/api';
import { formatRelativeTime, messagePreview } from '../utils/format';
import { ensureE2EEKeyPair } from '../utils/cryptoE2EE';
import Avatar from '../components/common/Avatar';
import ChatView from '../components/chat/ChatView';

export default function PersonalConversationsPage() {
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const { user, updateProfile } = useAuth();
  const { conversations, refreshAll, setRightPanelContext } = useWorkspace();
  const { presenceMap, startCall, socket } = useSocket();
  const { addToast } = useToast();

  const [userSearch, setUserSearch] = useState('');
  const [directoryUsers, setDirectoryUsers] = useState([]);
  const [activeConv, setActiveConv] = useState(null);
  const [loadError, setLoadError] = useState(false);

  const selected = conversations.find((c) => c.id === conversationId) || activeConv;

  // Debounce and cancel the directory search so fast typing cannot race.
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      api
        .get(`/users?q=${encodeURIComponent(userSearch)}`)
        .then((res) => {
          if (!cancelled) {
            setDirectoryUsers((res.users || []).filter((u) => u.id !== user?.id));
          }
        })
        .catch(() => {
          if (!cancelled) addToast('Could not load people. Check your connection.', 'error');
        });
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [userSearch, user?.id, addToast]);

  // The peer can turn encryption on or off: take their update without a reload.
  useEffect(() => {
    if (!socket) return undefined;
    const onConversationUpdated = ({ conversation } = {}) => {
      if (conversation && conversation.id === conversationId) refreshAll();
    };
    socket.on('conversation:updated', onConversationUpdated);
    return () => socket.off('conversation:updated', onConversationUpdated);
  }, [socket, conversationId, refreshAll]);

  useEffect(() => {
    if (!conversationId) {
      setActiveConv(null);
      setRightPanelContext(null);
      return;
    }
    api
      .get(`/conversations/${conversationId}`)
      .then((res) => {
        setActiveConv(res.conversation);
        // A read clears the counter through the socket event (message:read).
        return api.post(`/conversations/${conversationId}/read`);
      })
      .catch(() => setLoadError(true));
  }, [conversationId, refreshAll, setRightPanelContext]);

  const handleStartDm = async (targetUserId) => {
    try {
      const res = await api.post('/conversations', { userId: targetUserId });
      await refreshAll();
      navigate(`/app/dm/${res.conversation.id}`);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleToggleE2EE = async () => {
    if (!selected) return;
    try {
      // Encryption needs the other person's public key, otherwise text would stay readable.
      if (!selected.e2eeEnabled && !selected.peer?.e2eePublicKey) {
        addToast('The other person must set up encryption before you can turn it on.', 'error');
        return;
      }
      if (!selected.e2eeEnabled) {
        const { created } = await ensureE2EEKeyPair(user.id, updateProfile);
        if (created) addToast('Generated local ECDH P-256 identity key pair.', 'success');
      }
      const res = await api.patch(`/conversations/${selected.id}/e2ee`, {
        enabled: !selected.e2eeEnabled,
      });
      setActiveConv(res.conversation);
      await refreshAll();
      addToast(
        res.conversation.e2eeEnabled
          ? 'Client-side E2EE enabled for this conversation.'
          : 'Client-side E2EE disabled.',
        'info'
      );
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleStartCall = async (type) => {
    if (!selected?.peer) return;
    const callId = await startCall({
      type,
      scope: 'dm',
      targetId: selected.id,
      participants: [selected.peer],
      title: selected.peer.name,
    });
    if (callId) navigate(`/app/call/${callId}`);
  };

  if (conversationId && !selected && loadError) {
    return (
      <div className="p-8 space-y-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          This conversation is not available to you.
        </p>
        <Link to="/app/dm" className="kord-btn-secondary text-xs">
          Back to conversations
        </Link>
      </div>
    );
  }

  if (conversationId && selected) {
    const peerStatus = presenceMap[selected.peer?.id]?.status || selected.peer?.status || 'offline';
    const lastSeen = presenceMap[selected.peer?.id]?.lastSeen || selected.peer?.lastSeen;

    return (
      <ChatView
        targetType="dm"
        targetId={selected.id}
        title={selected.peer?.name || 'Direct Message'}
        subtitle={
          peerStatus === 'online'
            ? `Online • ${selected.peer?.title || `@${selected.peer?.username}`}`
            : `Last seen ${formatRelativeTime(lastSeen)}`
        }
        avatar={selected.peer?.avatar}
        status={peerStatus}
        entity={selected}
        pinnedIds={selected.pinnedMessageIds || []}
        onStartCall={handleStartCall}
        onToggleE2EE={handleToggleE2EE}
        onRefreshEntity={refreshAll}
      />
    );
  }

  return (
    <div className="h-full overflow-y-auto p-5 sm:p-8 space-y-6">
      <div>
        <h1 className="font-display text-[1.9rem] leading-none tracking-[-0.02em] text-slate-900 dark:text-slate-100">
          Personal conversations
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Search teammates to start a private 1:1 conversation or continue an existing thread.
        </p>
      </div>

      {/* User Directory Search */}
      <div className="kord-panel p-5 space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={userSearch}
            onChange={(e) => setUserSearch(e.target.value)}
            placeholder="Search people by name, username, email, or role..."
            className="kord-input pl-10"
          />
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {directoryUsers.map((person) => {
            const st = presenceMap[person.id]?.status || person.status;
            return (
              <div
                key={person.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-950/40"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar src={person.avatar} name={person.name} size="sm" status={st} />
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{person.name}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      @{person.username} • {person.title}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleStartDm(person.id)}
                  className="kord-btn-secondary text-xs py-1.5 px-2.5 shrink-0"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  Chat
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Existing DMs */}
      <div className="kord-panel p-5 space-y-3">
        <h2 className="text-sm font-semibold">Active Direct Threads</h2>
        {conversations.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-40" />
            Select any user above to begin messaging.
          </div>
        ) : (
          <div className="space-y-2">
            {conversations.map((conv) => (
              <button
                key={conv.id}
                type="button"
                onClick={() => navigate(`/app/dm/${conv.id}`)}
                className="w-full flex items-center justify-between gap-3 rounded-md p-3 hover:bg-slate-100 dark:hover:bg-slate-800/70 text-left transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar
                    src={conv.peer?.avatar}
                    name={conv.peer?.name}
                    size="md"
                    status={presenceMap[conv.peer?.id]?.status || conv.peer?.status}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{conv.peer?.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {messagePreview(conv.lastMessage)}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{formatRelativeTime(conv.updatedAt)}</p>
                  {conv.unreadCount > 0 && (
                    <span className="mt-1 inline-flex min-w-[20px] h-5 px-1.5 rounded-full bg-brand-600 text-[10px] font-bold text-slate-100 items-center justify-center">
                      {conv.unreadCount}
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
