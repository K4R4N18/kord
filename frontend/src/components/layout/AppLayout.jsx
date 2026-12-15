import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Outlet, NavLink, Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Users,
  Hash,
  Volume2,
  Plus,
  Bell,
  Settings,
  Shield,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  PhoneCall,
  Mic,
  MicOff,
  PhoneOff,
  ChevronDown,
  UserPlus,
  Search,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { formatDuration, formatRelativeTime, messagePreview } from '../../utils/format';
import { api } from '../../utils/api';
import { isVoiceListened, VOICE_INBOX_EVENT } from '../../utils/voice';
import Avatar from '../common/Avatar';
import KordMark from '../common/KordMark';
import RightPanel from './RightPanel';
import IncomingCallModal from './IncomingCallModal';

function RemoteAudio({ stream }) {
  const audioRef = useRef(null);
  useEffect(() => {
    if (audioRef.current && stream) audioRef.current.srcObject = stream;
  }, [stream]);
  return <audio ref={audioRef} autoPlay playsInline className="hidden" />;
}

export default function AppLayout() {
  const { user, theme, toggleTheme, logout } = useAuth();
  const {
    connected,
    presenceMap,
    notifications,
    unreadNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    voiceParticipants,
    activeVoiceChannel,
    leaveVoiceChannel,
    micMuted,
    toggleMic,
    activeCall,
    callSeconds,
    endCall,
    remoteStreams,
  } = useSocket();
  const {
    conversations,
    groups,
    teams,
    activeTeamId,
    setActiveTeamId,
    rightPanelOpen,
  } = useWorkspace();

  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileRightOpen, setMobileRightOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [sidebarFilter, setSidebarFilter] = useState('');
  const [voiceUnheard, setVoiceUnheard] = useState(0);

  // Each route gets its own tab title, so history entries and tabs are readable.
  useEffect(() => {
    const sections = [
      [/^\/app\/dm/, 'Direct messages'],
      [/^\/app\/groups/, 'Group chats'],
      [/^\/app\/teams\/[^/]+\/voice/, 'Voice room'],
      [/^\/app\/teams\/[^/]+\/channels/, 'Channel'],
      [/^\/app\/teams\/new/, 'Create workspace'],
      [/^\/app\/teams/, 'Workspace'],
      [/^\/app\/voice/, 'Voice inbox'],
      [/^\/app\/notifications/, 'Notifications'],
      [/^\/app\/settings\/security/, 'Privacy & security'],
      [/^\/app\/settings/, 'Settings'],
      [/^\/app\/calls?/, 'Calls'],
      [/^\/app\/?$/, 'Home'],
    ];
    const match = sections.find(([pattern]) => pattern.test(location.pathname));
    const unread = unreadNotifications > 0 ? `(${unreadNotifications}) ` : '';
    document.title = match
      ? `${unread}${match[1]} · Kord`
      : 'Kord — Unified Team Messaging & Collaboration';
  }, [location.pathname, unreadNotifications]);

  // The badge refreshes when a voice note arrives or is heard, not on every page change.
  const refreshVoiceUnheard = useCallback(() => {
    api
      .get('/voice/inbox?limit=50')
      .then((res) => {
        const list = res.items || [];
        setVoiceUnheard(
          list.filter((item) => !isVoiceListened(item.attachment?.id)).length
        );
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshVoiceUnheard();
    window.addEventListener(VOICE_INBOX_EVENT, refreshVoiceUnheard);
    return () => window.removeEventListener(VOICE_INBOX_EVENT, refreshVoiceUnheard);
  }, [refreshVoiceUnheard]);

  const activeTeam = teams.find((t) => t.id === activeTeamId) || teams[0] || null;
  const textChannels = (activeTeam?.channels || []).filter((c) => c.type === 'text');
  const voiceChannels = (activeTeam?.channels || []).filter((c) => c.type === 'voice');

  const getStatus = (u) => presenceMap[u?.id]?.status || u?.status || 'offline';

  const filteredDms = conversations.filter((c) =>
    !sidebarFilter || c.peer?.name?.toLowerCase().includes(sidebarFilter.toLowerCase())
  );
  const filteredGroups = groups.filter((g) =>
    !sidebarFilter || g.name?.toLowerCase().includes(sidebarFilter.toLowerCase())
  );

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const SidebarContent = (
    <div className="flex h-full flex-col bg-slate-50 dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800/80 w-72 shrink-0">
      {/* App Logo & Top Controls */}
      <div className="h-14 px-4 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between">
        <Link to="/app" className="flex items-center gap-2.5">
          <KordMark size="md" />
          <div>
            <span className="font-bold tracking-tight text-slate-900 dark:text-slate-100 text-base">
              Kord
            </span>
            <span
              className={`ml-2 inline-block w-2 h-2 rounded-full ${
                connected ? 'bg-emerald-500' : 'bg-amber-400'
              }`}
              title={connected ? 'Real-time connected' : 'Connecting...'}
            />
          </div>
        </Link>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleTheme}
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition"
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((o) => !o)}
              className="relative p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-brand-600 text-[10px] font-bold text-slate-100 flex items-center justify-center">
                  {unreadNotifications > 9 ? '9+' : unreadNotifications}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="fixed inset-x-2 top-16 z-50 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 shadow-lg dark:border-white/[0.08] dark:bg-slate-900 sm:absolute sm:inset-x-auto sm:left-0 sm:top-full sm:mt-2 sm:w-80">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Notifications ({unreadNotifications} unread)
                  </span>
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="text-brand-500 hover:text-brand-400 font-medium"
                    >
                      Mark all read
                    </button>
                  </div>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
                  {notifications.slice(0, 6).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        markNotificationRead(n.id);
                        setNotifOpen(false);
                        if (n.link) navigate(n.link);
                      }}
                      className={`w-full text-left px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition ${
                        !n.read ? 'bg-brand-500/5' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                          {n.title}
                        </p>
                        {!n.read && <span className="w-2 h-2 rounded-full bg-brand-500 mt-1 shrink-0" />}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                        {n.body}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {formatRelativeTime(n.createdAt)}
                      </p>
                    </button>
                  ))}
                  {notifications.length === 0 && (
                    <p className="p-4 text-center text-xs text-slate-500">All caught up!</p>
                  )}
                </div>
                <Link
                  to="/app/notifications"
                  onClick={() => setNotifOpen(false)}
                  className="block text-center py-2.5 text-xs font-medium text-brand-500 hover:bg-slate-50 dark:hover:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800"
                >
                  Open Notification Center
                </Link>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Quick Filter */}
      <div className="px-3 pt-3 pb-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={sidebarFilter}
            onChange={(e) => setSidebarFilter(e.target.value)}
            placeholder="Filter chats & groups..."
            className="w-full rounded-md bg-slate-200/70 dark:bg-slate-900 border border-transparent focus:border-brand-500/60 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Scrollable Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-5">
        {/* Workspace Switcher */}
        <div>
          <div className="flex items-center justify-between px-1 mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Team Workspaces
            </span>
            <Link
              to="/app/teams/new"
              onClick={() => setMobileMenuOpen(false)}
              className="p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-brand-400 transition"
              title="Create Team Workspace"
            >
              <Plus className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Workspace Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5">
            {teams.map((team) => {
              const selected = activeTeam?.id === team.id;
              return (
                <button
                  key={team.id}
                  type="button"
                  onClick={() => {
                    setActiveTeamId(team.id);
                    navigate(`/app/teams/${team.id}`);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium shrink-0 border transition ${
                    selected
                      ? 'bg-brand-600/15 border-brand-500/50 text-brand-600 dark:text-brand-300'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <Avatar src={team.avatar} name={team.name} size="xs" />
                  <span className="max-w-[110px] truncate">{team.name}</span>
                </button>
              );
            })}
          </div>

          {/* Active Workspace Channels */}
          {activeTeam && (
            <div className="mt-2 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/50 p-2 space-y-2">
              <div className="flex items-center justify-between px-1.5">
                <Link
                  to={`/app/teams/${activeTeam.id}`}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:text-brand-400 truncate"
                >
                  <span className="truncate">{activeTeam.name}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                </Link>
                <div className="flex items-center gap-1">
                  <Link
                    to={`/app/teams/${activeTeam.id}/members`}
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-200"
                    title="Team Members"
                  >
                    <Users className="w-3.5 h-3.5" />
                  </Link>
                  <Link
                    to={`/app/teams/${activeTeam.id}/invitations`}
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-200"
                    title="Team Invitations"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>

              {/* Text Channels */}
              <div className="space-y-0.5">
                <p className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Text Channels
                </p>
                {textChannels.map((ch) => (
                  <NavLink
                    key={ch.id}
                    to={`/app/teams/${activeTeam.id}/channels/${ch.id}`}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2 rounded-md px-2 py-1.5 text-xs font-medium transition ${
                        isActive
                          ? 'bg-slate-200/70 text-slate-900 dark:bg-white/[0.07] dark:text-paper'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
                      }`
                    }
                  >
                    <Hash className="w-3.5 h-3.5 opacity-70 shrink-0" />
                    <span className="truncate">{ch.name}</span>
                  </NavLink>
                ))}
              </div>

              {/* Voice Channels */}
              {voiceChannels.length > 0 && (
                <div className="space-y-0.5 pt-1">
                  <p className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Voice Channels
                  </p>
                  {voiceChannels.map((ch) => {
                    const liveMembers =
                      voiceParticipants[ch.id] ||
                      (ch.activeVoiceMembers || []).map((id) => ({ userId: id }));
                    return (
                      <NavLink
                        key={ch.id}
                        to={`/app/teams/${activeTeam.id}/voice/${ch.id}`}
                        onClick={() => setMobileMenuOpen(false)}
                        className={({ isActive }) =>
                          `flex items-center justify-between rounded-md px-2 py-1.5 text-xs font-medium transition ${
                            isActive
                              ? 'bg-emerald-600/20 text-emerald-500 dark:text-emerald-300 border border-emerald-500/30'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
                          }`
                        }
                      >
                        <span className="flex items-center gap-2 truncate">
                          <Volume2 className="w-3.5 h-3.5 opacity-70 shrink-0" />
                          <span className="truncate">{ch.name}</span>
                        </span>
                        {liveMembers.length > 0 && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-800 dark:text-emerald-400">
                            {liveMembers.length}
                          </span>
                        )}
                      </NavLink>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Voice Inbox */}
        <div>
          <NavLink
            to="/app/voice"
            onClick={() => setMobileMenuOpen(false)}
            className={({ isActive }) =>
              `flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs font-medium transition ${
                isActive
                  ? 'bg-brand-600/15 text-brand-600 dark:text-brand-300'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-900'
              }`
            }
          >
            <span className="inline-flex items-center gap-2">
              <Mic className="w-4 h-4" />
              Voice Inbox
            </span>
            {voiceUnheard > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-brand-600 text-[10px] font-bold text-slate-100 flex items-center justify-center shrink-0">
                {voiceUnheard}
              </span>
            )}
          </NavLink>
        </div>

        {/* Personal Conversations */}
        <div>
          <div className="flex items-center justify-between px-1 mb-1.5">
            <Link
              to="/app/dm"
              onClick={() => setMobileMenuOpen(false)}
              className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 hover:text-brand-400"
            >
              Personal Chats
            </Link>
            <Link
              to="/app/dm"
              onClick={() => setMobileMenuOpen(false)}
              className="p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-brand-400"
              title="Find user & start DM"
            >
              <Plus className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="space-y-0.5">
            {filteredDms.map((conv) => (
              <NavLink
                key={conv.id}
                to={`/app/dm/${conv.id}`}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex items-center justify-between gap-2 rounded-md px-2 py-1.5 transition ${
                    isActive
                      ? 'bg-brand-600/15 text-brand-600 dark:text-brand-300'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-900'
                  }`
                }
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar
                    src={conv.peer?.avatar}
                    name={conv.peer?.name}
                    size="sm"
                    status={getStatus(conv.peer)}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-medium truncate">{conv.peer?.name}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {messagePreview(conv.lastMessage, 'Start chatting')}
                    </p>
                  </div>
                </div>
                {conv.unreadCount > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-brand-600 text-[10px] font-bold text-slate-100 flex items-center justify-center shrink-0">
                    {conv.unreadCount}
                  </span>
                )}
              </NavLink>
            ))}
          </div>
        </div>

        {/* Group Conversations */}
        <div>
          <div className="flex items-center justify-between px-1 mb-1.5">
            <Link
              to="/app/groups"
              onClick={() => setMobileMenuOpen(false)}
              className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 hover:text-brand-400"
            >
              Group Chats
            </Link>
            <Link
              to="/app/groups/new"
              onClick={() => setMobileMenuOpen(false)}
              className="p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-brand-400"
              title="Create Group Chat"
            >
              <Plus className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="space-y-0.5">
            {filteredGroups.map((grp) => (
              <NavLink
                key={grp.id}
                to={`/app/groups/${grp.id}`}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex items-center justify-between gap-2 rounded-md px-2 py-1.5 transition ${
                    isActive
                      ? 'bg-brand-600/15 text-brand-600 dark:text-brand-300'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-900'
                  }`
                }
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar src={grp.avatar} name={grp.name} size="sm" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium truncate">{grp.name}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {grp.members?.length || 0} members
                    </p>
                  </div>
                </div>
                {grp.unreadCount > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-brand-600 text-[10px] font-bold text-slate-100 flex items-center justify-center shrink-0">
                    {grp.unreadCount}
                  </span>
                )}
              </NavLink>
            ))}
          </div>
        </div>
      </div>

      {/* Connected Voice Room Dock */}
      {activeVoiceChannel && (
        <div className="mx-3 mb-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5 flex items-center justify-between gap-2">
          <Link
            to={`/app/teams/${activeVoiceChannel.team.id}/voice/${activeVoiceChannel.channel.id}`}
            className="min-w-0"
          >
            <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-400 truncate">
              Voice Connected
            </p>
            <p className="text-xs text-slate-300 truncate">
              #{activeVoiceChannel.channel.name}
            </p>
          </Link>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleMic}
              className="p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200"
              title={micMuted ? 'Unmute' : 'Mute'}
            >
              {micMuted ? <MicOff className="w-3.5 h-3.5 text-rose-700 dark:text-rose-400" /> : <Mic className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={leaveVoiceChannel}
              className="p-1.5 rounded-md bg-rose-700 hover:bg-rose-600 text-slate-100"
              title="Disconnect voice"
            >
              <PhoneOff className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* User Footer */}
      <div className="border-t border-slate-200 dark:border-slate-800/80 p-3 flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-900/60">
        <Link
          to="/app/settings"
          onClick={() => setMobileMenuOpen(false)}
          className="flex items-center gap-2.5 min-w-0 flex-1 rounded-md p-1 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition"
        >
          <Avatar src={user?.avatar} name={user?.name} size="sm" status={user?.status || 'online'} />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              {user?.name}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {user?.customStatus || `@${user?.username}`}
            </p>
          </div>
        </Link>
        <div className="flex items-center gap-1 shrink-0">
          <Link
            to="/app/settings/security"
            onClick={() => setMobileMenuOpen(false)}
            className="p-1.5 rounded-md text-slate-500 hover:text-brand-400 hover:bg-slate-200/70 dark:hover:bg-slate-800"
            title="Privacy & Security"
          >
            <Shield className="w-4 h-4" />
          </Link>
          <Link
            to="/app/settings"
            onClick={() => setMobileMenuOpen(false)}
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800"
            title="User Settings"
          >
            <Settings className="w-4 h-4" />
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="p-1.5 rounded-md text-slate-500 hover:text-rose-400 hover:bg-slate-200/70 dark:hover:bg-slate-800"
            title="Log out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  const isCallPage = location.pathname.startsWith('/app/call');
  const isVoicePage = /\/app\/teams\/[^/]+\/voice\//.test(location.pathname);

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Left Sidebar */}
      <div className="hidden lg:flex h-full">{SidebarContent}</div>

      {/* Mobile Left Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="h-full">{SidebarContent}</div>
          <div
            className="flex-1 bg-slate-950/80 "
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Middle Panel */}
      <main className="flex-1 min-w-0 flex flex-col h-full bg-slate-50 dark:bg-slate-900/50">
        {/* Mobile Top Bar */}
        <div className="lg:hidden h-12 px-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="p-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Open navigation"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="text-sm font-bold">Kord</span>
          <button
            type="button"
            onClick={() => setMobileRightOpen(true)}
            className="p-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-brand-600 dark:text-brand-400"
          >
            Details
          </button>
        </div>

        {/* Active Call Mini-Bar (when navigated away from call view) */}
        {activeCall && !isCallPage && (
          <div className="px-4 py-2 bg-emerald-600/15 border-b border-emerald-500/30 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-400 font-medium">
              <PhoneCall className="w-4 h-4 animate-pulse" />
              <span>
                Active {activeCall.type} call with {activeCall.title} •{' '}
                {activeCall.status === 'active' ? formatDuration(callSeconds) : 'Ringing...'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate(`/app/call/${activeCall.callId}`)}
                className="rounded-md bg-emerald-700 hover:bg-emerald-600 text-slate-100 px-2.5 py-1 font-medium"
              >
                Return to Call
              </button>
              <button
                type="button"
                onClick={endCall}
                className="rounded-md bg-rose-700 hover:bg-rose-600 text-slate-100 px-2.5 py-1 font-medium"
              >
                End
              </button>
            </div>
          </div>
        )}

        {/* Remote audio stays mounted here so a call keeps its sound on other pages */}
        {!isCallPage && !isVoicePage &&
          Object.entries(remoteStreams).map(([uid, item]) => (
            <RemoteAudio key={uid} stream={item.stream} />
          ))}

        <div className="flex-1 min-h-0 flex">
          <div className="flex-1 min-w-0 h-full overflow-hidden">
            <Outlet />
          </div>

          {/* Desktop Collapsible Right Panel */}
          {rightPanelOpen && (
            <div className="hidden xl:flex h-full">
              <RightPanel />
            </div>
          )}
        </div>
      </main>

      {/* Mobile Right Drawer */}
      {mobileRightOpen && (
        <div className="fixed inset-0 z-50 xl:hidden flex justify-end">
          <div
            className="flex-1 bg-slate-950/80 "
            onClick={() => setMobileRightOpen(false)}
          />
          <RightPanel onCloseMobile={() => setMobileRightOpen(false)} />
        </div>
      )}

      <IncomingCallModal />
    </div>
  );
}
