import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  MessageSquare,
  Users,
  Hash,
  UserPlus,
  Bell,
  Plus,
  Video,
  ShieldCheck,
  ArrowRight,
  MailCheck,
  Link2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useSocket } from '../context/SocketContext';
import { api } from '../utils/api';
import { formatRelativeTime, messagePreview } from '../utils/format';
import Avatar from '../components/common/Avatar';

export default function DashboardPage() {
  const { user } = useAuth();
  const { conversations, groups, teams, setRightPanelContext } = useWorkspace();
  const { unreadNotifications, presenceMap } = useSocket();
  const navigate = useNavigate();
  const [myInvites, setMyInvites] = useState([]);
  const [invitesError, setInvitesError] = useState(false);
  const [inviteCode, setInviteCode] = useState('');

  useEffect(() => {
    setRightPanelContext(null);
    api
      .get('/invitations/me')
      .then((res) => {
        setMyInvites(res.invitations || []);
        setInvitesError(false);
      })
      .catch(() => setInvitesError(true));
  }, [setRightPanelContext]);

  const unreadDms = conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
  const unreadGroups = groups.reduce((sum, g) => sum + (g.unreadCount || 0), 0);

  const handleOpenInvite = (e) => {
    e.preventDefault();
    const raw = inviteCode.trim();
    if (!raw) return;
    const token = raw.includes('/invite/') ? raw.split('/invite/').pop().split(/[?#]/)[0] : raw;
    if (token) navigate(`/invite/${token}`);
  };

  return (
    <div className="h-full overflow-y-auto p-5 sm:p-8 space-y-8">
      {/* Hero Banner */}
      <div className="kord-panel flex flex-col justify-between gap-6 p-6 sm:flex-row sm:items-center sm:p-8">
        <div className="space-y-3">
          <span className="kord-chip">
            <ShieldCheck className="h-3 w-3" /> Real-time workspace ready
          </span>
          <h1 className="font-display text-[2.1rem] leading-none tracking-[-0.02em] sm:text-[2.5rem]">
            Welcome back, {user?.name}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-xl">
            Jump straight into your direct conversations, team channels, voice rooms, or launch an instant WebRTC call.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5 shrink-0">
          <Link to="/app/dm" className="kord-btn-primary">
            <MessageSquare className="w-4 h-4" /> New Message
          </Link>
          <Link to="/app/groups/new" className="kord-btn-secondary">
            <Plus className="w-4 h-4" /> Create Group
          </Link>
          <Link to="/app/teams/new" className="kord-btn-secondary">
            <Plus className="w-4 h-4" /> Create Team
          </Link>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          to="/app/dm"
          className="kord-panel p-4 hover:border-brand-500/50 transition flex items-center justify-between"
        >
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Personal Chats</p>
            <p className="text-2xl font-bold mt-1">{conversations.length}</p>
            <p className="text-[11px] text-brand-600 dark:text-brand-400 mt-0.5">{unreadDms} unread</p>
          </div>
          <MessageSquare className="w-8 h-8 text-brand-500/40" />
        </Link>

        <Link
          to="/app/groups"
          className="kord-panel p-4 hover:border-brand-500/50 transition flex items-center justify-between"
        >
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Group Chats</p>
            <p className="text-2xl font-bold mt-1">{groups.length}</p>
            <p className="text-[11px] text-emerald-800 dark:text-emerald-400 mt-0.5">{unreadGroups} unread</p>
          </div>
          <Users className="w-8 h-8 text-emerald-500/40" />
        </Link>

        <Link
          to={teams[0] ? `/app/teams/${teams[0].id}` : '/app/teams/new'}
          className="kord-panel p-4 hover:border-brand-500/50 transition flex items-center justify-between"
        >
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Team Workspaces</p>
            <p className="text-2xl font-bold mt-1">{teams.length}</p>
            <p className="text-[11px] text-brand-500 dark:text-brand-400 mt-0.5">Channels &amp; voice</p>
          </div>
          <Hash className="w-8 h-8 text-brand-500/30" />
        </Link>

        <Link
          to="/app/notifications"
          className="kord-panel p-4 hover:border-brand-500/50 transition flex items-center justify-between"
        >
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Notifications</p>
            <p className="text-2xl font-bold mt-1">{unreadNotifications}</p>
            <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">Unread alerts</p>
          </div>
          <Bell className="w-8 h-8 text-amber-700 dark:text-amber-500/40" />
        </Link>
      </div>

      {invitesError && (
        <div className="kord-panel p-4 text-xs text-rose-700 dark:text-rose-400">
          Could not load your workspace invitations. Reload the page to try again.
        </div>
      )}

      {/* Pending Team Invitations for User */}
      {myInvites.length > 0 && (
        <div className="kord-panel p-5 space-y-3 border-brand-500/30">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <MailCheck className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            <span>Pending Workspace Invitations</span>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            {myInvites.map((inv) => (
              <div
                key={inv.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar src={inv.team?.avatar} name={inv.team?.name} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{inv.team?.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      Invited by {inv.inviter?.name} • Role: {inv.role}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(`/invite/${inv.token}`)}
                  className="kord-btn-primary text-xs py-1.5 px-3 shrink-0"
                >
                  Review
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Conversations & Workspaces Grid */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="kord-panel p-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Recent Direct Conversations</h2>
            <Link to="/app/dm" className="text-xs text-brand-600 dark:text-brand-400 hover:underline">
              View all
            </Link>
          </div>
          {conversations.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
              <p>No direct conversations yet.</p>
              <Link to="/app/dm" className="kord-btn-secondary text-xs inline-flex">
                Find a teammate to chat
              </Link>
            </div>
          ) : (
            <div className="space-y-2">
              {conversations.slice(0, 4).map((c) => (
                <Link
                  key={c.id}
                  to={`/app/dm/${c.id}`}
                  className="flex items-center justify-between gap-3 rounded-xl p-2.5 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      src={c.peer?.avatar}
                      name={c.peer?.name}
                      size="sm"
                      status={presenceMap[c.peer?.id]?.status || c.peer?.status}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{c.peer?.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {messagePreview(c.lastMessage)}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                    {formatRelativeTime(c.updatedAt)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="kord-panel p-5 space-y-4 min-w-0">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Your Team Workspaces</h2>
            <Link to="/app/teams/new" className="text-xs text-brand-600 dark:text-brand-400 hover:underline">
              + New Team
            </Link>
          </div>

          {teams.length === 0 ? (
            <div className="py-4 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
              <p>You have not created or joined a team workspace yet.</p>
              <Link to="/app/teams/new" className="kord-btn-primary text-xs inline-flex">
                Create Team Workspace
              </Link>
            </div>
          ) : (
            <div className="space-y-2.5">
              {teams.map((team) => {
                const firstChannel = (team.channels || []).find((c) => c.type === 'text');
                return (
                  <div
                    key={team.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={team.avatar} name={team.name} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{team.name}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {team.members?.length || 0} members • {team.channels?.length || 0} channels • Role: {team.myRole}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Link
                        to={`/app/teams/${team.id}/invitations`}
                        className="kord-btn-secondary text-xs py-1.5 px-2.5"
                        title="Invite members"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                      </Link>
                      <Link
                        to={
                          firstChannel
                            ? `/app/teams/${team.id}/channels/${firstChannel.id}`
                            : `/app/teams/${team.id}`
                        }
                        className="kord-btn-primary text-xs py-1.5 px-3"
                      >
                        Open <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Join via Invite Token / URL */}
          <form
            onSubmit={handleOpenInvite}
            className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
          >
            <Link2 className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
            <input
              type="text"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              placeholder="Paste workspace invite link or token..."
              className="flex-1 bg-transparent text-xs focus:outline-none text-slate-900 dark:text-slate-100 placeholder:text-slate-500"
            />
            <button type="submit" className="kord-btn-secondary text-xs py-1.5 px-3">
              Join
            </button>
          </form>
        </div>
      </div>

      {/* Quick WebRTC Call Card */}
      <div className="kord-panel p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-500/15 text-emerald-800 dark:text-emerald-400 flex items-center justify-center">
            <Video className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold">Audio, Video &amp; Screen Sharing</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Start a peer-to-peer WebRTC call from any DM, Group, or Voice Channel.
            </p>
          </div>
        </div>
        <Link to="/app/calls" className="kord-btn-secondary text-xs">
          Open Call Center &amp; History
        </Link>
      </div>
    </div>
  );
}
