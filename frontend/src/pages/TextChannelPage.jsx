import React, { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useWorkspace } from '../context/WorkspaceContext';
import ChatView from '../components/chat/ChatView';

export default function TextChannelPage() {
  const { teamId, channelId } = useParams();
  const { teams, loadingWorkspace, setActiveTeamId, refreshAll } = useWorkspace();

  useEffect(() => {
    if (teamId) setActiveTeamId(teamId);
  }, [teamId, setActiveTeamId]);

  const team = teams.find((t) => t.id === teamId);
  const channel = (team?.channels || []).find((c) => c.id === channelId);

  if (!team || !channel) {
    if (loadingWorkspace) {
      return <div className="p-8 text-sm text-slate-500 dark:text-slate-400">Loading channel...</div>;
    }
    return (
      <div className="p-8 space-y-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          This channel is not available to you.
        </p>
        <Link to={`/app/teams/${teamId}`} className="kord-btn-secondary text-xs">
          Back to workspace
        </Link>
      </div>
    );
  }

  const allowedRoles = channel.permissions?.writeRoles || ['Owner', 'Admin', 'Moderator', 'Member'];
  const canPost = allowedRoles.includes(team.myRole);

  return (
    <ChatView
      targetType="channel"
      targetId={channel.id}
      title={channel.name}
      subtitle={`${team.name} • ${channel.description || 'Team text channel'}`}
      entity={channel}
      team={team}
      canPost={canPost}
      readOnlyReason={`Only ${allowedRoles.join(', ')} can post in #${channel.name}. Your role is ${team.myRole}.`}
      pinnedIds={channel.pinnedMessageIds || []}
      onRefreshEntity={refreshAll}
    />
  );
}
