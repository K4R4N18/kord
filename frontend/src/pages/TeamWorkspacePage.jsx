import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Hash,
  Volume2,
  Users,
  UserPlus,
  Plus,
  Pencil,
  Trash2,
  Shield,
  Lock,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { api } from '../utils/api';
import Avatar from '../components/common/Avatar';

export default function TeamWorkspacePage() {
  const { teamId } = useParams();
  const navigate = useNavigate();
  const { teams, loadingWorkspace, setActiveTeamId, refreshAll, setRightPanelContext } =
    useWorkspace();
  const { addToast, confirm } = useToast();

  const [team, setTeam] = useState(null);
  const [newChannel, setNewChannel] = useState({
    name: '',
    type: 'text',
    description: '',
    adminsOnly: false,
  });
  const [editingChannel, setEditingChannel] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    setRightPanelContext(null);
    setActiveTeamId(teamId);
    api
      .get(`/teams/${teamId}`)
      .then((res) => {
        setTeam(res.team);
        setLoadFailed(false);
      })
      .catch(() => setLoadFailed(true));
  }, [teamId, setActiveTeamId, setRightPanelContext]);

  // The workspace context receives live channel/team updates, so it wins over the local copy.
  const currentTeam = teams.find((t) => t.id === teamId) || team;
  const canManage = currentTeam?.myRole === 'Owner' || currentTeam?.myRole === 'Admin';

  const reloadTeam = async () => {
    const res = await api.get(`/teams/${teamId}`);
    setTeam(res.team);
    await refreshAll();
  };

  const handleCreateChannel = async (e) => {
    e.preventDefault();
    if (!newChannel.name.trim()) return;
    try {
      await api.post(`/channels/team/${teamId}`, {
        name: newChannel.name,
        type: newChannel.type,
        description: newChannel.description,
        writeRoles: newChannel.adminsOnly
          ? ['Owner', 'Admin']
          : ['Owner', 'Admin', 'Moderator', 'Member'],
      });
      setNewChannel({ name: '', type: 'text', description: '', adminsOnly: false });
      addToast('Channel created.', 'success');
      await reloadTeam();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleRenameChannel = async (e) => {
    e.preventDefault();
    if (!editingChannel) return;
    try {
      await api.patch(`/channels/${editingChannel.id}`, {
        name: editingChannel.name,
        description: editingChannel.description,
      });
      setEditingChannel(null);
      addToast('Channel updated.', 'success');
      await reloadTeam();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleDeleteTeam = async () => {
    const ok = await confirm({
      title: `Delete ${currentTeam.name}`,
      message:
        'Every channel, message and invitation in this workspace is removed. This cannot be undone.',
      confirmLabel: 'Delete workspace',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/teams/${teamId}`);
      addToast('Workspace deleted.', 'info');
      setActiveTeamId(null);
      await refreshAll();
      navigate('/app');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleDeleteChannel = async (ch) => {
    const ok = await confirm({
      title: `Delete #${ch.name}`,
      message: 'All messages in this channel will be permanently removed.',
      confirmLabel: 'Delete Channel',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/channels/${ch.id}`);
      addToast(`Deleted #${ch.name}.`, 'info');
      await reloadTeam();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  if (!currentTeam) {
    if (loadingWorkspace) {
      return (
        <div className="p-8 text-sm text-slate-500 dark:text-slate-400">Loading workspace...</div>
      );
    }
    return (
      <div className="p-8 space-y-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {loadFailed
            ? 'Could not load this workspace. Check your connection and reload.'
            : 'This workspace is not available to you.'}
        </p>
        <Link to="/app" className="kord-btn-secondary text-xs">
          Back to dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto p-5 sm:p-8 space-y-6">
      {/* Workspace Header */}
      <div className="kord-panel p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar src={currentTeam.avatar} name={currentTeam.name} size="lg" />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-[1.9rem] leading-none tracking-[-0.02em]">
                {currentTeam.name}
              </h1>
              <span className="rounded-full bg-brand-500/15 text-brand-600 dark:text-brand-400 px-2.5 py-0.5 text-xs font-medium">
                {currentTeam.myRole}
              </span>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{currentTeam.description}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link to={`/app/teams/${teamId}/members`} className="kord-btn-secondary text-xs">
            <Users className="w-4 h-4" /> Members ({currentTeam.members?.length || 0})
          </Link>
          <Link to={`/app/teams/${teamId}/invitations`} className="kord-btn-primary text-xs">
            <UserPlus className="w-4 h-4" /> Invitations &amp; Links
          </Link>
          {currentTeam.myRole === 'Owner' && (
            <button
              type="button"
              onClick={handleDeleteTeam}
              className="kord-btn-secondary text-xs text-rose-700 dark:text-rose-400"
              title="Delete workspace"
            >
              <Trash2 className="w-4 h-4" /> Delete workspace
            </button>
          )}
        </div>
      </div>

      {/* Channels List */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 kord-panel p-5 space-y-4 min-w-0">
          <h2 className="text-sm font-semibold">Workspace Channels</h2>
          <div className="space-y-2.5">
            {(currentTeam.channels || []).map((ch) => {
              const isVoice = ch.type === 'voice';
              const restricted =
                (ch.permissions?.writeRoles || []).length < 4;

              return (
                <div
                  key={ch.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-3 hover:border-brand-500/40 transition"
                >
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        isVoice
                          ? `/app/teams/${teamId}/voice/${ch.id}`
                          : `/app/teams/${teamId}/channels/${ch.id}`
                      )
                    }
                    className="flex items-center gap-3 text-left min-w-0 flex-1"
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isVoice
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                          : 'bg-brand-500/15 text-brand-600 dark:text-brand-400'
                      }`}
                    >
                      {isVoice ? <Volume2 className="w-4 h-4" /> : <Hash className="w-4 h-4" />}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold truncate">#{ch.name}</span>
                        {restricted && (
                          <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-400">
                            <Lock className="w-2.5 h-2.5" /> Admins Only
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {ch.description || (isVoice ? 'Voice room' : 'Text channel')}
                      </p>
                    </div>
                  </button>

                  {canManage && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setEditingChannel({ ...ch })}
                        className="p-1.5 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-100"
                        title="Rename / edit channel"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteChannel(ch)}
                        className="p-1.5 rounded-md hover:bg-rose-500/15 text-slate-500 dark:text-slate-400 hover:text-rose-400"
                        title="Delete channel"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Create / Edit Channel Form */}
        <div className="kord-panel p-5 space-y-4 h-fit min-w-0">
          {!canManage ? (
            <div className="text-xs text-slate-500 dark:text-slate-400 space-y-2">
              <Shield className="w-6 h-6 text-slate-500" />
              <p className="font-semibold text-slate-200">Channel Permissions</p>
              <p>Only Workspace Owners and Admins can create, rename, or delete channels.</p>
            </div>
          ) : editingChannel ? (
            <form onSubmit={handleRenameChannel} className="space-y-3">
              <h3 className="text-sm font-semibold">Edit #{editingChannel.name}</h3>
              <input
                type="text"
                required
                value={editingChannel.name}
                onChange={(e) => setEditingChannel({ ...editingChannel, name: e.target.value })}
                className="kord-input"
              />
              <textarea
                rows={2}
                value={editingChannel.description ?? ''}
                onChange={(e) =>
                  setEditingChannel({ ...editingChannel, description: e.target.value })
                }
                className="kord-input"
                placeholder="Channel description"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingChannel(null)}
                  className="kord-btn-secondary flex-1 text-xs"
                >
                  Cancel
                </button>
                <button type="submit" className="kord-btn-primary flex-1 text-xs">
                  Save
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleCreateChannel} className="space-y-3">
              <h3 className="text-sm font-semibold flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-brand-600 dark:text-brand-400" /> Create Channel
              </h3>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Channel Name</label>
                <input
                  type="text"
                  required
                  value={newChannel.name}
                  onChange={(e) => setNewChannel({ ...newChannel, name: e.target.value })}
                  className="kord-input"
                  placeholder="e.g. backend-ops"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Category</label>
                <select
                  value={newChannel.type}
                  onChange={(e) => setNewChannel({ ...newChannel, type: e.target.value })}
                  className="kord-input"
                >
                  <option value="text">Text Channel (#)</option>
                  <option value="voice">Voice Channel (Audio Room)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={newChannel.description}
                  onChange={(e) => setNewChannel({ ...newChannel, description: e.target.value })}
                  className="kord-input"
                  placeholder="Purpose of this room..."
                />
              </div>
              {newChannel.type === 'text' && (
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newChannel.adminsOnly}
                    onChange={(e) => setNewChannel({ ...newChannel, adminsOnly: e.target.checked })}
                    className="rounded-md border-slate-600"
                  />
                  Restrict posting to Owner &amp; Admins
                </label>
              )}
              <button type="submit" className="kord-btn-primary w-full text-xs">
                Create Channel
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
