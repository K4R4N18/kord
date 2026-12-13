import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Crown, UserMinus, ArrowLeft, UserPlus, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { api } from '../utils/api';
import Avatar from '../components/common/Avatar';

export default function TeamMembersPage() {
  const { teamId } = useParams();
  const { user } = useAuth();
  const { presenceMap } = useSocket();
  const { refreshAll, setRightPanelContext } = useWorkspace();
  const { addToast, confirm } = useToast();

  const [team, setTeam] = useState(null);

  const loadTeam = useCallback(async () => {
    try {
      const res = await api.get(`/teams/${teamId}`);
      setTeam(res.team);
    } catch (err) {
      addToast(err.message, 'error');
    }
  }, [teamId, addToast]);

  useEffect(() => {
    setRightPanelContext(null);
    loadTeam();
  }, [loadTeam, setRightPanelContext]);

  const handleRoleChange = async (memberId, role) => {
    try {
      const res = await api.patch(`/teams/${teamId}/members/${memberId}/role`, { role });
      setTeam(res.team);
      await refreshAll();
      addToast(`Updated role to ${role}.`, 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleRemove = async (member) => {
    const ok = await confirm({
      title: 'Remove team member',
      message: `Remove ${member.user.name} from ${team.name}?`,
      confirmLabel: 'Remove Member',
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await api.delete(`/teams/${teamId}/members/${member.userId}`);
      setTeam(res.team);
      await refreshAll();
      addToast(`${member.user.name} removed from workspace.`, 'info');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleTransferOwnership = async (member) => {
    const ok = await confirm({
      title: 'Transfer Workspace Ownership',
      message: `Transfer ownership of "${team.name}" to ${member.user.name}? You will become an Admin.`,
      confirmLabel: 'Transfer Ownership',
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await api.post(`/teams/${teamId}/transfer-ownership`, {
        newOwnerId: member.userId,
      });
      setTeam(res.team);
      await refreshAll();
      addToast(`Ownership transferred to ${member.user.name}.`, 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  if (!team) return <div className="p-8 text-sm text-slate-500 dark:text-slate-400">Loading members...</div>;

  const isOwner = team.myRole === 'Owner';
  const isAdminOrOwner = isOwner || team.myRole === 'Admin';

  return (
    <div className="h-full overflow-y-auto p-5 sm:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            to={`/app/teams/${teamId}`}
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-brand-400 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to {team.name}
          </Link>
          <h1 className="font-display text-[1.9rem] leading-none tracking-[-0.02em]">
            Team members &amp; roles
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage permissions across Owner, Admin, Moderator, and Member roles.
          </p>
        </div>

        <Link to={`/app/teams/${teamId}/invitations`} className="kord-btn-primary text-xs">
          <UserPlus className="w-4 h-4" /> Invite Collaborators
        </Link>
      </div>

      <div className="kord-panel divide-y divide-slate-200 dark:divide-slate-800/80">
        {team.members.map((entry) => {
          const st = presenceMap[entry.userId]?.status || entry.user?.status || 'offline';
          // An Admin cannot change another Admin, so show a plain badge instead of a wrong select.
          const canEditRole =
            isAdminOrOwner &&
            entry.role !== 'Owner' &&
            entry.userId !== user?.id &&
            (isOwner || entry.role !== 'Admin');

          return (
            <div
              key={entry.userId}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Avatar src={entry.user?.avatar} name={entry.user?.name} size="md" status={st} />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold truncate">
                      {entry.user?.name} {entry.userId === user?.id ? '(You)' : ''}
                    </p>
                    {entry.role === 'Owner' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400 px-2 py-0.5 text-[10px] font-semibold">
                        <Crown className="w-3 h-3" /> Owner
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    @{entry.user?.username} • {entry.user?.email}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {canEditRole ? (
                  <select
                    value={entry.role}
                    onChange={(e) => handleRoleChange(entry.userId, e.target.value)}
                    className="rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs font-medium"
                  >
                    {isOwner && <option value="Admin">Admin</option>}
                    <option value="Moderator">Moderator</option>
                    <option value="Member">Member</option>
                  </select>
                ) : (
                  <span className="rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium">
                    {entry.role}
                  </span>
                )}

                {isOwner && entry.userId !== user?.id && (
                  <button
                    type="button"
                    onClick={() => handleTransferOwnership(entry)}
                    className="kord-btn-secondary text-xs py-1.5 px-2.5"
                    title="Transfer Ownership"
                  >
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                    Make Owner
                  </button>
                )}

                {canEditRole && (
                  <button
                    type="button"
                    onClick={() => handleRemove(entry)}
                    className="p-2 rounded-md text-rose-700 dark:text-rose-400 hover:bg-rose-500/15 transition"
                    title="Remove from workspace"
                  >
                    <UserMinus className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
