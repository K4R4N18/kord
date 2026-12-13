import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Plus, Users } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { useSocket } from '../context/SocketContext';
import { api } from '../utils/api';
import Avatar from '../components/common/Avatar';
import ChatView from '../components/chat/ChatView';

export default function GroupConversationsPage() {
  const { groupId } = useParams();
  const navigate = useNavigate();
  const { groups, refreshAll, setRightPanelContext } = useWorkspace();
  const { startCall } = useSocket();
  const [activeGroup, setActiveGroup] = useState(null);
  const [loadError, setLoadError] = useState(false);

  const selected = groups.find((g) => g.id === groupId) || activeGroup;

  useEffect(() => {
    if (!groupId) {
      setActiveGroup(null);
      setRightPanelContext(null);
      return;
    }
    api
      .get(`/groups/${groupId}`)
      .then((res) => {
        setActiveGroup(res.group);
        // A read clears the counter through the socket event (message:read).
        return api.post(`/groups/${groupId}/read`);
      })
      .catch(() => setLoadError(true));
  }, [groupId, refreshAll, setRightPanelContext]);

  const handleStartCall = async (type) => {
    if (!selected) return;
    const callId = await startCall({
      type,
      scope: 'group',
      targetId: selected.id,
      participants: selected.memberProfiles || [],
      title: selected.name,
    });
    if (callId) navigate(`/app/call/${callId}`);
  };

  if (groupId && !selected && loadError) {
    return (
      <div className="p-8 space-y-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          This group is not available to you.
        </p>
        <Link to="/app/groups" className="kord-btn-secondary text-xs">
          Back to groups
        </Link>
      </div>
    );
  }

  if (groupId && selected) {
    return (
      <ChatView
        targetType="group"
        targetId={selected.id}
        title={selected.name}
        subtitle={`${selected.members?.length || 0} members • ${selected.description || 'Group chat'}`}
        avatar={selected.avatar}
        entity={selected}
        pinnedIds={selected.pinnedMessageIds || []}
        onStartCall={handleStartCall}
        onRefreshEntity={async () => {
          const res = await api.get(`/groups/${selected.id}`);
          setActiveGroup(res.group);
          await refreshAll();
        }}
      />
    );
  }

  return (
    <div className="h-full overflow-y-auto p-5 sm:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-[1.9rem] leading-none tracking-[-0.02em] text-slate-900 dark:text-slate-100">
            Group conversations
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Multi-member discussions with dedicated group info, roles, pins, and group calls.
          </p>
        </div>
        <Link to="/app/groups/new" className="kord-btn-primary">
          <Plus className="w-4 h-4" /> Create Group
        </Link>
      </div>

      {groups.length === 0 ? (
        <div className="kord-panel p-10 text-center">
          <Users className="w-10 h-10 mx-auto text-slate-500 dark:text-slate-400 mb-3" />
          <p className="text-sm text-slate-500 dark:text-slate-400">You are not part of any group chats yet.</p>
          <Link to="/app/groups/new" className="kord-btn-primary mt-4">
            Create your first group
          </Link>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {groups.map((grp) => (
            <button
              key={grp.id}
              type="button"
              onClick={() => navigate(`/app/groups/${grp.id}`)}
              className="kord-panel p-5 text-left hover:border-brand-500/50 transition space-y-3"
            >
              <div className="flex items-center justify-between">
                <Avatar src={grp.avatar} name={grp.name} size="md" />
                {grp.unreadCount > 0 && (
                  <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-bold text-slate-100">
                    {grp.unreadCount} new
                  </span>
                )}
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 dark:text-slate-100 truncate">{grp.name}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-1">
                  {grp.description || 'No description'}
                </p>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <span>{grp.members?.length || 0} participants</span>
                <span className="text-brand-600 dark:text-brand-400 font-medium">Open →</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
