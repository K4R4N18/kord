import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../utils/api';
import { useAuth } from './AuthContext';
import { useSocket } from './SocketContext';
import { useToast } from './ToastContext';
import { notifyVoiceInboxChanged } from '../utils/voice';

const WorkspaceContext = createContext(null);

// Keep per-viewer fields from the copy we already hold when a shared broadcast arrives.
function mergeGroup(prev, incoming) {
  return {
    ...prev,
    ...incoming,
    lastMessage: incoming.lastMessage ?? prev.lastMessage,
    unreadCount: prev.unreadCount,
    isMuted: prev.isMuted,
  };
}

function mergeTeam(prev, incoming) {
  return {
    ...prev,
    ...incoming,
    myRole: incoming.myRole ?? prev.myRole,
  };
}

export function WorkspaceProvider({ children }) {
  const { user } = useAuth();
  const { socket } = useSocket();
  const { addToast } = useToast();

  const [conversations, setConversations] = useState([]);
  const [groups, setGroups] = useState([]);
  const [teams, setTeams] = useState([]);
  const [activeTeamId, setActiveTeamId] = useState(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(true);

  // Right panel state: { open, contextType, entity, messages }
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [rightPanelContext, setRightPanelContext] = useState(null);

  const refreshAll = useCallback(async () => {
    if (!user) {
      setConversations([]);
      setGroups([]);
      setTeams([]);
      setActiveTeamId(null);
      setRightPanelContext(null);
      setLoadingWorkspace(false);
      return;
    }
    try {
      const [dmRes, grpRes, teamRes] = await Promise.all([
        api.get('/conversations'),
        api.get('/groups'),
        api.get('/teams'),
      ]);
      setConversations(dmRes.conversations || []);
      setGroups(grpRes.groups || []);
      const fetchedTeams = teamRes.teams || [];
      setTeams(fetchedTeams);
      if (fetchedTeams.length > 0) {
        setActiveTeamId((prev) =>
          prev && fetchedTeams.some((t) => t.id === prev) ? prev : fetchedTeams[0].id
        );
      }
    } catch {
      // handled gracefully
    } finally {
      setLoadingWorkspace(false);
    }
  }, [user]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = ({ message }) => {
      const isMine = message.senderId === user?.id;

      // The sidebar voice badge follows a new note without an extra inbox request.
      if (!isMine && (message.attachments || []).some((att) => att.kind === 'voice')) {
        notifyVoiceInboxChanged();
      }

      if (message.targetType === 'dm') {
        setConversations((prev) =>
          prev
            .map((c) =>
              c.id === message.targetId
                ? {
                    ...c,
                    lastMessage: message,
                    updatedAt: message.createdAt,
                    unreadCount:
                      isMine || c.lastMessage?.id === message.id
                        ? c.unreadCount
                        : (c.unreadCount || 0) + 1,
                  }
                : c
            )
            .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
        );
      } else if (message.targetType === 'group') {
        setGroups((prev) =>
          prev
            .map((g) =>
              g.id === message.targetId
                ? {
                    ...g,
                    lastMessage: message,
                    updatedAt: message.createdAt,
                    unreadCount:
                      isMine || g.lastMessage?.id === message.id
                        ? g.unreadCount
                        : (g.unreadCount || 0) + 1,
                  }
                : g
            )
            .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
        );
      }
    };

    // Sidebar preview must follow edits, deletes and reactions.
    const handleMessageUpdated = ({ message }) => {
      setConversations((prev) =>
        prev.map((c) =>
          c.lastMessage?.id === message.id ? { ...c, lastMessage: message } : c
        )
      );
      setGroups((prev) =>
        prev.map((g) =>
          g.lastMessage?.id === message.id ? { ...g, lastMessage: message } : g
        )
      );
    };

    // Opening or reading a thread clears the counter instead of leaving it stale.
    const handleRead = ({ targetType, targetId }) => {
      if (targetType === 'dm') {
        setConversations((prev) =>
          prev.map((c) => (c.id === targetId ? { ...c, unreadCount: 0 } : c))
        );
      } else if (targetType === 'group') {
        setGroups((prev) => prev.map((g) => (g.id === targetId ? { ...g, unreadCount: 0 } : g)));
      }
    };

    const handleGroupChange = ({ group }) => {
      setGroups((prev) => {
        const exists = prev.some((g) => g.id === group.id);
        return exists ? prev.map((g) => (g.id === group.id ? mergeGroup(g, group) : g)) : [group, ...prev];
      });
    };

    const handleGroupRemoved = ({ groupId }) => {
      setGroups((prev) => prev.filter((g) => g.id !== groupId));
    };

    const handleTeamUpdate = ({ team }) => {
      if (!team) return;
      setTeams((prev) => prev.map((t) => (t.id === team.id ? mergeTeam(t, team) : t)));
    };

    const handleTeamRemoved = ({ teamId }) => {
      setTeams((prev) => prev.filter((t) => t.id !== teamId));
      setActiveTeamId((prev) => (prev === teamId ? null : prev));
    };

    const handleChannelCreated = ({ channel }) => {
      setTeams((prev) =>
        prev.map((t) =>
          t.id === channel.teamId
            ? {
                ...t,
                channels: (t.channels || []).some((c) => c.id === channel.id)
                  ? t.channels
                  : [...(t.channels || []), channel],
              }
            : t
        )
      );
    };

    const handleChannelUpdated = ({ channel }) => {
      setTeams((prev) =>
        prev.map((t) =>
          t.id === channel.teamId
            ? {
                ...t,
                channels: (t.channels || []).map((c) => (c.id === channel.id ? channel : c)),
              }
            : t
        )
      );
    };

    const handleChannelDeleted = ({ channelId, teamId }) => {
      setTeams((prev) =>
        prev.map((t) =>
          t.id === teamId
            ? { ...t, channels: (t.channels || []).filter((c) => c.id !== channelId) }
            : t
        )
      );
    };

    // Peer profile, avatar or status changes must reach the lists that store the profile.
    const handleUserUpdated = ({ user: updated }) => {
      if (!updated?.id) return;
      setConversations((prev) =>
        prev.map((c) => (c.peer?.id === updated.id ? { ...c, peer: updated } : c))
      );
      setGroups((prev) =>
        prev.map((g) => ({
          ...g,
          memberProfiles: (g.memberProfiles || []).map((m) => (m.id === updated.id ? updated : m)),
        }))
      );
      setTeams((prev) =>
        prev.map((t) => ({
          ...t,
          members: (t.members || []).map((m) =>
            m.userId === updated.id ? { ...m, user: updated } : m
          ),
        }))
      );
    };

    const handleInvitationReceived = ({ invitation }) => {
      if (invitation?.team?.name) {
        addToast(`New invitation: ${invitation.team.name}`, 'info');
      }
      refreshAll();
    };

    socket.on('message:receive', handleNewMessage);
    socket.on('message:updated', handleMessageUpdated);
    socket.on('message:read', handleRead);
    socket.on('group:created', handleGroupChange);
    socket.on('group:updated', handleGroupChange);
    socket.on('group:removed', handleGroupRemoved);
    socket.on('team:updated', handleTeamUpdate);
    socket.on('team:removed', handleTeamRemoved);
    socket.on('channel:created', handleChannelCreated);
    socket.on('channel:updated', handleChannelUpdated);
    socket.on('channel:deleted', handleChannelDeleted);
    socket.on('user:updated', handleUserUpdated);
    socket.on('invitation:received', handleInvitationReceived);

    return () => {
      socket.off('message:receive', handleNewMessage);
      socket.off('message:updated', handleMessageUpdated);
      socket.off('message:read', handleRead);
      socket.off('group:created', handleGroupChange);
      socket.off('group:updated', handleGroupChange);
      socket.off('group:removed', handleGroupRemoved);
      socket.off('team:updated', handleTeamUpdate);
      socket.off('team:removed', handleTeamRemoved);
      socket.off('channel:created', handleChannelCreated);
      socket.off('channel:updated', handleChannelUpdated);
      socket.off('channel:deleted', handleChannelDeleted);
      socket.off('user:updated', handleUserUpdated);
      socket.off('invitation:received', handleInvitationReceived);
    };
  }, [socket, user?.id, addToast, refreshAll]);

  const value = useMemo(
    () => ({
      conversations,
      groups,
      teams,
      activeTeamId,
      setActiveTeamId,
      loadingWorkspace,
      refreshAll,
      rightPanelOpen,
      setRightPanelOpen,
      rightPanelContext,
      setRightPanelContext,
    }),
    [
      conversations,
      groups,
      teams,
      activeTeamId,
      loadingWorkspace,
      refreshAll,
      rightPanelOpen,
      rightPanelContext,
    ]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  return useContext(WorkspaceContext);
}
