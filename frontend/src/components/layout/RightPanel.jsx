import React, { useEffect, useState } from 'react';
import {
  X,
  Pin,
  Users,
  Paperclip,
  ShieldCheck,
  UserPlus,
  Crown,
  VolumeX,
  Volume2,
  UserMinus,
  Hash,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useSocket } from '../../context/SocketContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../utils/api';
import { formatRelativeTime } from '../../utils/format';
import Avatar from '../common/Avatar';
import AttachmentPreview from '../common/AttachmentPreview';
import { decryptFromPeer } from '../../utils/cryptoE2EE';

// Pinned encrypted messages need the same local decryption as the main feed.
function PinnedText({ message, peerKey, userId }) {
  const [text, setText] = useState(message.content);

  useEffect(() => {
    let active = true;
    if (!message.encrypted || !message.ciphertext || !userId) {
      setText(message.content);
      return undefined;
    }
    decryptFromPeer(userId, peerKey, message.ciphertext).then((plain) => {
      if (active && plain) setText(plain);
    });
    return () => {
      active = false;
    };
  }, [message, peerKey, userId]);

  return (
    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap break-words">
      {text}
    </p>
  );
}

export default function RightPanel({ onCloseMobile }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { presenceMap } = useSocket();
  const { addToast, confirm } = useToast();
  const { rightPanelOpen, setRightPanelOpen, rightPanelContext, refreshAll } = useWorkspace();
  const [tab, setTab] = useState('overview'); // overview | members | files | pins
  const [addingMember, setAddingMember] = useState(false);
  const [allUsers, setAllUsers] = useState([]);

  // The add-member form is per chat; do not keep it open when the chat changes.
  useEffect(() => {
    setAddingMember(false);
  }, [rightPanelContext?.entity?.id, rightPanelContext?.type]);

  if (!rightPanelOpen || !rightPanelContext) return null;

  const { type, title, subtitle, entity, team, messages = [], pinnedIds = [], onRefresh } =
    rightPanelContext;

  const pinnedMessages = messages.filter((m) => pinnedIds.includes(m.id));
  const sharedAttachments = messages.flatMap((m) =>
    (m.attachments || []).map((att) => ({ ...att, senderName: m.sender?.name, createdAt: m.createdAt }))
  );

  const getStatus = (u) => presenceMap[u?.id]?.status || u?.status || 'offline';

  const openAddGroupMember = async () => {
    try {
      const res = await api.get('/users');
      const existing = new Set(entity.members || []);
      setAllUsers((res.users || []).filter((u) => !existing.has(u.id)));
      setAddingMember(true);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleAddGroupMember = async (userId) => {
    try {
      await api.post(`/groups/${entity.id}/members`, { userId });
      addToast('Member added to group.', 'success');
      setAddingMember(false);
      await refreshAll();
      if (onRefresh) onRefresh();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handlePromoteDemoteGroup = async (targetUserId, isAdmin) => {
    try {
      await api.patch(`/groups/${entity.id}/members/role`, { userId: targetUserId, isAdmin });
      addToast(isAdmin ? 'Promoted to Group Admin.' : 'Changed role to Member.', 'success');
      await refreshAll();
      if (onRefresh) onRefresh();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleRemoveGroupMember = async (targetUserId, name) => {
    const ok = await confirm({
      title: 'Remove member',
      message: `Remove ${name} from ${entity.name}?`,
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/groups/${entity.id}/members/${targetUserId}`);
      addToast(`${name} removed from group.`, 'info');
      await refreshAll();
      if (onRefresh) onRefresh();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleLeaveGroup = async () => {
    const ok = await confirm({
      title: `Leave ${entity.name}`,
      message: 'You stop receiving messages and notifications from this group.',
      confirmLabel: 'Leave group',
      danger: true,
    });
    if (!ok || !user) return;
    try {
      await api.delete(`/groups/${entity.id}/members/${user.id}`);
      addToast(`Left ${entity.name}.`, 'info');
      await refreshAll();
      navigate('/app/groups');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleToggleGroupMute = async () => {
    try {
      const res = await api.post(`/groups/${entity.id}/mute`);
      addToast(res.isMuted ? 'Group notifications muted.' : 'Group notifications unmuted.', 'info');
      await refreshAll();
      if (onRefresh) onRefresh();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  return (
    <aside className="w-80 shrink-0 border-l border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/95 flex flex-col h-full">
      {/* Header */}
      <div className="h-14 px-4 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between">
        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
          Details &amp; Context
        </span>
        <button
          type="button"
          onClick={() => {
            setRightPanelOpen(false);
            if (onCloseMobile) onCloseMobile();
          }}
          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          title="Collapse details panel"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-4 gap-1 p-2 border-b border-slate-200 dark:border-slate-800/80 text-xs">
        {[
          { id: 'overview', label: 'Info' },
          { id: 'members', label: 'Members' },
          { id: 'files', label: `Files (${sharedAttachments.length})` },
          { id: 'pins', label: `Pins (${pinnedMessages.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`py-1.5 px-1.5 rounded-md font-medium truncate transition ${
              tab === t.id
                ? 'bg-brand-600/15 text-brand-600 dark:text-brand-300'
                : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800/70'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {tab === 'overview' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 p-4 text-center">
              {type === 'dm' && entity?.peer && (
                <>
                  <div className="flex justify-center">
                    <Avatar
                      src={entity.peer.avatar}
                      name={entity.peer.name}
                      size="xl"
                      status={getStatus(entity.peer)}
                    />
                  </div>
                  <h4 className="mt-3 font-semibold text-slate-900 dark:text-slate-100">
                    {entity.peer.name}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    @{entity.peer.username} • {entity.peer.title || 'Member'}
                  </p>
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                    {entity.peer.bio || 'No bio set.'}
                  </p>
                  <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-slate-200/70 dark:bg-slate-800 px-3 py-1 text-[11px] text-slate-700 dark:text-slate-300">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        getStatus(entity.peer) === 'online' ? 'bg-emerald-500' : 'bg-slate-500'
                      }`}
                    />
                    {getStatus(entity.peer) === 'online'
                      ? 'Online now'
                      : `Last seen ${formatRelativeTime(presenceMap[entity.peer.id]?.lastSeen || entity.peer.lastSeen)}`}
                  </div>
                </>
              )}

              {type === 'group' && entity && (
                <>
                  <div className="flex justify-center">
                    <Avatar src={entity.avatar} name={entity.name} size="xl" />
                  </div>
                  <h4 className="mt-3 font-semibold text-slate-900 dark:text-slate-100">{entity.name}</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {entity.members?.length || 0} members
                  </p>
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {entity.description || 'Group conversation'}
                  </p>
                  <button
                    type="button"
                    onClick={handleToggleGroupMute}
                    className="mt-3 kord-btn-secondary text-xs w-full"
                  >
                    {entity.isMuted ? (
                      <>
                        <Volume2 className="w-3.5 h-3.5" /> Unmute Notifications
                      </>
                    ) : (
                      <>
                        <VolumeX className="w-3.5 h-3.5" /> Mute Notifications
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleLeaveGroup}
                    className="mt-2 kord-btn-secondary text-xs w-full text-rose-700 dark:text-rose-400"
                  >
                    <UserMinus className="w-3.5 h-3.5" /> Leave group
                  </button>
                </>
              )}

              {type === 'channel' && entity && (
                <>
                  <div className="mx-auto w-12 h-12 rounded-md bg-brand-600/15 text-brand-600 dark:text-brand-400 flex items-center justify-center">
                    <Hash className="w-6 h-6" />
                  </div>
                  <h4 className="mt-3 font-semibold text-slate-900 dark:text-slate-100">
                    #{entity.name}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{team?.name}</p>
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {entity.description || 'Team workspace channel'}
                  </p>
                  <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 text-left">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Posting Permissions
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {(entity.permissions?.writeRoles || []).map((role) => (
                        <span
                          key={role}
                          className="rounded-md bg-brand-500/10 text-brand-500 dark:text-brand-300 px-2 py-0.5 text-[11px] font-medium"
                        >
                          {role}
                        </span>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            {type === 'dm' && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1.5">
                <div className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  <span>Conversation Security</span>
                </div>
                <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                  {entity?.e2eeEnabled
                    ? 'Client-side Web Crypto (ECDH P-256 + AES-256-GCM) encryption is enabled for new messages.'
                    : 'Private conversation protected by JWT participant authorization. Toggle E2EE in chat header.'}
                </p>
              </div>
            )}

            {team && (
              <div className="space-y-2">
                <Link
                  to={`/app/teams/${team.id}/members`}
                  className="kord-btn-secondary w-full text-xs justify-start"
                >
                  <Users className="w-3.5 h-3.5" /> Manage Workspace Members
                </Link>
                <Link
                  to={`/app/teams/${team.id}/invitations`}
                  className="kord-btn-secondary w-full text-xs justify-start"
                >
                  <UserPlus className="w-3.5 h-3.5" /> Team Invitations &amp; Links
                </Link>
              </div>
            )}
          </div>
        )}

        {tab === 'members' && (
          <div className="space-y-3">
            {type === 'group' && entity && (
              <>
                {entity.admins?.includes(user?.id) && (
                  <button
                    type="button"
                    onClick={openAddGroupMember}
                    className="kord-btn-primary w-full text-xs py-2"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> Add Participant
                  </button>
                )}

                {addingMember && (
                  <div className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/70 p-2.5 space-y-1.5 max-h-44 overflow-y-auto">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 px-1">
                      <span>Select user to add</span>
                      <button type="button" onClick={() => setAddingMember(false)}>
                        Close
                      </button>
                    </div>
                    {allUsers.length === 0 ? (
                      <p className="text-xs text-slate-500 px-1 py-2">All users are already in this group.</p>
                    ) : (
                      allUsers.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => handleAddGroupMember(u.id)}
                          className="w-full flex items-center gap-2 rounded-md p-1.5 hover:bg-slate-200 dark:hover:bg-slate-800 text-left text-xs"
                        >
                          <Avatar src={u.avatar} name={u.name} size="xs" />
                          <span className="truncate flex-1 text-slate-800 dark:text-slate-200">{u.name}</span>
                          <span className="text-brand-500 font-medium">Add</span>
                        </button>
                      ))
                    )}
                  </div>
                )}

                <div className="space-y-1.5">
                  {(entity.memberProfiles || []).map((member) => {
                    const isAdmin = entity.admins?.includes(member.id);
                    const viewerIsAdmin = entity.admins?.includes(user?.id);
                    return (
                      <div
                        key={member.id}
                        className="flex items-center justify-between gap-2 rounded-md p-2 hover:bg-slate-100 dark:hover:bg-slate-800/60"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar
                            src={member.avatar}
                            name={member.name}
                            size="sm"
                            status={getStatus(member)}
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                              {member.name}
                              {member.id === user?.id ? ' (You)' : ''}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {isAdmin ? 'Group Admin' : 'Member'}
                            </p>
                          </div>
                        </div>

                        {viewerIsAdmin && member.id !== user?.id && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handlePromoteDemoteGroup(member.id, !isAdmin)}
                              className="p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 text-amber-700 dark:text-amber-500"
                              title={isAdmin ? 'Demote to Member' : 'Promote to Admin'}
                            >
                              <Crown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveGroupMember(member.id, member.name)}
                              className="p-1 rounded-md hover:bg-rose-500/20 text-rose-700 dark:text-rose-400"
                              title="Remove from group"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {type === 'channel' && team && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Online &amp; Workspace Members ({team.members?.length || 0})
                </p>
                {(team.members || []).map((entry) => (
                  <div
                    key={entry.userId}
                    className="flex items-center justify-between gap-2 rounded-md p-2 hover:bg-slate-100 dark:hover:bg-slate-800/60"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        src={entry.user?.avatar}
                        name={entry.user?.name}
                        size="sm"
                        status={getStatus(entry.user)}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                          {entry.user?.name}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">{entry.user?.title}</p>
                      </div>
                    </div>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {entry.role}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {type === 'dm' && entity && (
              <div className="space-y-2">
                {[user, entity.peer].filter(Boolean).map((member) => (
                  <div key={member.id} className="flex items-center gap-2.5 rounded-md p-2">
                    <Avatar
                      src={member.avatar}
                      name={member.name}
                      size="sm"
                      status={getStatus(member)}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                        {member.name} {member.id === user?.id ? '(You)' : ''}
                      </p>
                      <p className="text-[11px] text-slate-500">@{member.username}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'files' && (
          <div className="space-y-3">
            {sharedAttachments.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-500">
                <Paperclip className="w-7 h-7 mx-auto mb-2 opacity-40" />
                No shared media or files yet.
              </div>
            ) : (
              sharedAttachments.map((att, idx) => (
                <div key={`${att.id || idx}_${att.createdAt}`} className="space-y-1">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {att.senderName} • {formatRelativeTime(att.createdAt)}
                  </p>
                  <AttachmentPreview attachment={att} />
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'pins' && (
          <div className="space-y-2.5">
            {pinnedMessages.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-500">
                <Pin className="w-7 h-7 mx-auto mb-2 opacity-40" />
                No pinned messages in {title || 'this chat'}.
              </div>
            ) : (
              pinnedMessages.map((pm) => (
                <div
                  key={pm.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {pm.sender?.name}
                    </span>
                    <span>{formatRelativeTime(pm.createdAt)}</span>
                  </div>
                  <PinnedText
                    message={pm}
                    peerKey={entity?.peer?.e2eePublicKey}
                    userId={user?.id}
                  />
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
