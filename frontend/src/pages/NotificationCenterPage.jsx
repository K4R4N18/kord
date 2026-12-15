import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  MessageSquare,
  AtSign,
  UserPlus,
  PhoneMissed,
  Megaphone,
  ClipboardCheck,
} from 'lucide-react';
import { useSocket } from '../context/SocketContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatRelativeTime } from '../utils/format';

const TYPE_ICONS = {
  message: MessageSquare,
  group: MessageSquare,
  mention: AtSign,
  team_invite: UserPlus,
  invite_accepted: UserPlus,
  call_missed: PhoneMissed,
  announcement: Megaphone,
  commitment: ClipboardCheck,
};

export default function NotificationCenterPage() {
  const { notifications, unreadNotifications, markNotificationRead, markAllNotificationsRead } =
    useSocket();
  const { setRightPanelContext } = useWorkspace();
  const navigate = useNavigate();
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    setRightPanelContext(null);
  }, [setRightPanelContext]);

  const list = notifications.filter((n) => {
    if (filter === 'unread') return !n.read;
    if (filter === 'mentions') return n.type === 'mention';
    if (filter === 'invites') return n.type === 'team_invite' || n.type === 'invite_accepted';
    return true;
  });

  return (
    <div className="h-full overflow-y-auto p-5 sm:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-[1.9rem] leading-none tracking-[-0.02em]">
            Notification center
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {unreadNotifications} unread alert(s) across messages, mentions, calls, commitments, and workspace invitations.
          </p>
        </div>

        <button
          type="button"
          onClick={markAllNotificationsRead}
          className="kord-btn-secondary text-xs"
        >
          <CheckCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" /> Mark All Read
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'all', label: 'All' },
          { id: 'unread', label: 'Unread' },
          { id: 'mentions', label: 'Mentions' },
          { id: 'invites', label: 'Invitations' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition ${
              filter === tab.id
                ? 'bg-slate-900 text-slate-100 dark:bg-paper dark:text-slate-950'
                : 'bg-slate-200/70 text-slate-600 dark:bg-white/[0.04] dark:text-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="kord-panel divide-y divide-slate-200 dark:divide-slate-800/80">
        {list.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            <Bell className="w-8 h-8 mx-auto mb-2 opacity-40" />
            No notifications match this filter.
          </div>
        ) : (
          list.map((n) => {
            const Icon = TYPE_ICONS[n.type] || Bell;
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  markNotificationRead(n.id);
                  if (n.link) navigate(n.link);
                }}
                className={`w-full text-left p-4 flex items-start justify-between gap-4 hover:bg-slate-100/70 dark:hover:bg-slate-800/50 transition ${
                  !n.read ? 'bg-brand-500/5' : ''
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-brand-500/15 text-brand-600 dark:text-brand-400 flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold">{n.title}</p>
                      {!n.read && <span className="w-2 h-2 rounded-full bg-brand-500" />}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{n.body}</p>
                  </div>
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                  {formatRelativeTime(n.createdAt)}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
