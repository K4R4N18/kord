import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Copy, Link2, Mail, Trash2, Check, Clock } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { api } from '../utils/api';
import { formatRelativeTime } from '../utils/format';

export default function TeamInvitationsPage() {
  const { teamId } = useParams();
  const { teams, setRightPanelContext } = useWorkspace();
  const { addToast, confirm } = useToast();

  const [invitations, setInvitations] = useState([]);
  const [copiedId, setCopiedId] = useState(null);
  const [directForm, setDirectForm] = useState({ identifier: '', role: 'Member', expiresInDays: 7 });
  const [linkForm, setLinkForm] = useState({ role: 'Member', expiresInDays: 7, maxUses: 15 });

  const team = teams.find((t) => t.id === teamId);
  const canCreate = team?.myRole === 'Owner' || team?.myRole === 'Admin';

  const loadInvites = useCallback(async () => {
    try {
      const res = await api.get(`/invitations/team/${teamId}`);
      setInvitations(res.invitations || []);
    } catch (err) {
      addToast(err.message, 'error');
    }
  }, [teamId, addToast]);

  useEffect(() => {
    setRightPanelContext(null);
    loadInvites();
  }, [loadInvites, setRightPanelContext]);

  const handleDirectInvite = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/invitations/team/${teamId}`, {
        type: 'direct',
        identifier: directForm.identifier,
        role: directForm.role,
        expiresInDays: directForm.expiresInDays,
      });
      setDirectForm({ identifier: '', role: 'Member', expiresInDays: 7 });
      addToast('Direct invitation sent!', 'success');
      loadInvites();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleGenerateLink = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/invitations/team/${teamId}`, {
        type: 'link',
        role: linkForm.role,
        expiresInDays: linkForm.expiresInDays,
        maxUses: linkForm.maxUses,
      });
      addToast('Unique invitation link generated!', 'success');
      loadInvites();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleRevoke = async (inv) => {
    const ok = await confirm({
      title: 'Revoke invitation',
      message: 'This invitation link or direct invite will immediately stop working.',
      confirmLabel: 'Revoke',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/invitations/${inv.id}`);
      addToast('Invitation revoked.', 'info');
      loadInvites();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const copyInviteUrl = async (inv) => {
    const url = `${window.location.origin}/invite/${inv.token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(inv.id);
      addToast('Invitation link copied to clipboard.', 'success');
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Browsers block the clipboard on insecure origins; never claim it worked.
      addToast('Could not copy the link. Select the link text and copy it.', 'error');
    }
  };

  return (
    <div className="h-full overflow-y-auto p-5 sm:p-8 space-y-6">
      <div>
        <Link
          to={`/app/teams/${teamId}`}
          className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-brand-400 mb-2"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to {team?.name || 'Workspace'}
        </Link>
        <h1 className="font-display text-[1.9rem] leading-none tracking-[-0.02em]">
          Team invitations &amp; shareable links
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Invite collaborators directly by email/username or create expiring multi-use invite links.
        </p>
      </div>

      {canCreate && (
        <div className="grid lg:grid-cols-2 gap-6">
          {/* Direct Invite */}
          <form onSubmit={handleDirectInvite} className="kord-panel p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Mail className="w-4 h-4 text-brand-600 dark:text-brand-400" />
              <span>Invite User by Email or Username</span>
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Email or Username</label>
              <input
                type="text"
                required
                value={directForm.identifier}
                onChange={(e) => setDirectForm({ ...directForm, identifier: e.target.value })}
                className="kord-input"
                placeholder="e.g. omarfarooq or omar.farooq@kord.dev"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Assigned Role</label>
                <select
                  value={directForm.role}
                  onChange={(e) => setDirectForm({ ...directForm, role: e.target.value })}
                  className="kord-input"
                >
                  <option value="Member">Member</option>
                  <option value="Moderator">Moderator</option>
                  <option value="Admin">Admin</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Expires (days)</label>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={directForm.expiresInDays}
                  onChange={(e) =>
                    setDirectForm({ ...directForm, expiresInDays: Number(e.target.value) })
                  }
                  className="kord-input"
                />
              </div>
            </div>
            <button type="submit" className="kord-btn-primary w-full text-xs">
              Send Invitation
            </button>
          </form>

          {/* Shareable Link */}
          <form onSubmit={handleGenerateLink} className="kord-panel p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Link2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <span>Generate Shareable Invitation Link</span>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Role</label>
                <select
                  value={linkForm.role}
                  onChange={(e) => setLinkForm({ ...linkForm, role: e.target.value })}
                  className="kord-input"
                >
                  <option value="Member">Member</option>
                  <option value="Moderator">Moderator</option>
                  <option value="Admin">Admin</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Expires (days)</label>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={linkForm.expiresInDays}
                  onChange={(e) =>
                    setLinkForm({ ...linkForm, expiresInDays: Number(e.target.value) })
                  }
                  className="kord-input"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Max Uses</label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={linkForm.maxUses}
                  onChange={(e) => setLinkForm({ ...linkForm, maxUses: Number(e.target.value) })}
                  className="kord-input"
                />
              </div>
            </div>
            <button type="submit" className="kord-btn-primary w-full text-xs">
              Generate Unique Invite Link
            </button>
          </form>
        </div>
      )}

      {/* Invitations Table */}
      <div className="kord-panel p-5 space-y-3">
        <h2 className="text-sm font-semibold">Workspace Invitations ({invitations.length})</h2>
        <div className="space-y-2.5">
          {invitations.map((inv) => {
            const inviteUrl = `${window.location.origin}/invite/${inv.token}`;
            return (
              <div
                key={inv.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold">
                      {inv.type === 'link'
                        ? 'Shareable Link'
                        : inv.invitee?.name || inv.invitedEmail || 'Direct Invite'}
                    </span>
                    <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold bg-brand-500/15 text-brand-600 dark:text-brand-400">
                      {inv.role}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        inv.isValid
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                          : 'bg-slate-500/20 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {inv.isValid
                        ? 'Active'
                        : inv.isExpired
                          ? 'Expired'
                          : inv.limitReached
                            ? 'Limit reached'
                            : inv.status}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">{inviteUrl}</p>
                  <p className="text-[11px] text-slate-500 flex items-center gap-2">
                    <Clock className="w-3 h-3" />
                    Uses: {inv.uses}/{inv.maxUses} • Expires{' '}
                    {new Date(inv.expiresAt).toLocaleDateString()} • Created{' '}
                    {formatRelativeTime(inv.createdAt)}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => copyInviteUrl(inv)}
                    className="kord-btn-secondary text-xs py-1.5"
                  >
                    {copiedId === inv.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy Link
                      </>
                    )}
                  </button>
                  <Link to={`/invite/${inv.token}`} className="kord-btn-secondary text-xs py-1.5">
                    Open
                  </Link>
                  {canCreate && inv.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => handleRevoke(inv)}
                      className="p-2 rounded-md text-rose-700 dark:text-rose-400 hover:bg-rose-500/15"
                      title="Revoke invitation"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {invitations.length === 0 && (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">No invitations created yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
