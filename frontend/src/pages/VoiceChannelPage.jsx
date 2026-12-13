import React, { useEffect, useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Volume2, Mic, MicOff, PhoneOff, Headphones, Radio, Hand } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { useSocket } from '../context/SocketContext';
import usePushToTalk from '../hooks/usePushToTalk';
import Avatar from '../components/common/Avatar';

function RemoteAudioPlayer({ stream }) {
  const audioRef = useRef(null);
  useEffect(() => {
    if (audioRef.current && stream) {
      audioRef.current.srcObject = stream;
    }
  }, [stream]);
  return <audio ref={audioRef} autoPlay playsInline className="hidden" />;
}

export default function VoiceChannelPage() {
  const { teamId, channelId } = useParams();
  const { teams, loadingWorkspace, setActiveTeamId, setRightPanelContext } = useWorkspace();
  const {
    voiceParticipants,
    activeVoiceChannel,
    joinVoiceChannel,
    leaveVoiceChannel,
    micMuted,
    toggleMic,
    remoteStreams,
    mediaDevices,
    selectedAudioInput,
    setSelectedAudioInput,
    refreshDevices,
    pttEnabled,
    setPttEnabled,
    pttActive,
    startTalking,
    stopTalking,
    raiseHand,
    lowerHand,
    handsRaised,
    myHandRaised,
  } = useSocket();

  const isConnectedHere = activeVoiceChannel?.channel?.id === channelId;

  usePushToTalk({
    enabled: pttEnabled,
    active: isConnectedHere,
    onStart: startTalking,
    onStop: stopTalking,
  });

  useEffect(() => {
    if (teamId) setActiveTeamId(teamId);
    setRightPanelContext(null);
    refreshDevices();
  }, [teamId, setActiveTeamId, setRightPanelContext, refreshDevices]);

  const team = teams.find((t) => t.id === teamId);
  const channel = (team?.channels || []).find((c) => c.id === channelId);

  if (!team || !channel) {
    if (loadingWorkspace) {
      return (
        <div className="p-8 text-sm text-slate-500 dark:text-slate-400">
          Loading voice channel...
        </div>
      );
    }
    return (
      <div className="p-8 space-y-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          This voice channel is not available to you.
        </p>
        <Link to={`/app/teams/${teamId}`} className="kord-btn-secondary text-xs">
          Back to workspace
        </Link>
      </div>
    );
  }

  // Live socket state wins; fall back to the stored member ids for people who were
  // already in the room before this socket connected.
  const connectedMembers = voiceParticipants[channel.id]?.length
    ? voiceParticipants[channel.id]
    : (channel.activeVoiceMembers || []).map((uid) => ({
        userId: uid,
        user: team.members?.find((m) => m.userId === uid)?.user,
      }));

  return (
    <div className="h-full overflow-y-auto p-5 sm:p-8 flex flex-col justify-between gap-6">
      {/* Hidden WebRTC remote audio streams */}
      {Object.entries(remoteStreams).map(([uid, item]) => (
        <RemoteAudioPlayer key={uid} stream={item.stream} />
      ))}

      <div className="space-y-6">
        <div className="kord-panel p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-500/15 text-emerald-800 dark:text-emerald-400 flex items-center justify-center">
              <Volume2 className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold">#{channel.name}</h1>
                {isConnectedHere && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 text-emerald-800 dark:text-emerald-400 px-2.5 py-0.5 text-xs font-medium">
                    <Radio className="w-3 h-3 animate-pulse" /> Connected
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {team.name} • {channel.description || 'Real-time WebRTC team voice room'}
              </p>
            </div>
          </div>

          {!isConnectedHere ? (
            <button
              type="button"
              onClick={() => joinVoiceChannel(team, channel)}
              className="kord-btn-primary"
            >
              <Headphones className="w-4 h-4" /> Join Voice Room
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPttEnabled(!pttEnabled)}
                className={`kord-btn-secondary text-xs ${
                  pttEnabled ? 'border-emerald-500/40 text-emerald-800 dark:text-emerald-400' : ''
                }`}
                title="When on, hold Space to transmit"
              >
                {pttActive ? 'Talking…' : pttEnabled ? 'Push to talk: on' : 'Push to talk: off'}
                <kbd className="ml-1 rounded border border-slate-300 px-1 font-mono text-[10px] dark:border-slate-700">
                  Space
                </kbd>
              </button>
              <button
                type="button"
                onClick={myHandRaised ? lowerHand : raiseHand}
                className={`kord-btn-secondary text-xs ${
                  myHandRaised ? 'border-amber-500/40 text-amber-700 dark:text-amber-500' : ''
                }`}
                title={myHandRaised ? 'Lower your hand' : 'Raise your hand'}
              >
                <Hand className="w-4 h-4" />
                {myHandRaised ? 'Lower hand' : 'Raise hand'}
              </button>
              <button
                type="button"
                onClick={toggleMic}
                className={`kord-btn-secondary ${micMuted ? 'border-rose-500/40 text-rose-700 dark:text-rose-400' : ''}`}
                title={pttEnabled ? 'Push-to-talk is on: hold Space to speak' : 'Toggle your microphone'}
              >
                {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                {pttEnabled ? (pttActive ? 'Talking…' : 'Hold Space to talk') : micMuted ? 'Unmute Mic' : 'Mute Mic'}
              </button>
              <button
                type="button"
                onClick={leaveVoiceChannel}
                className="inline-flex items-center gap-2 rounded-md bg-rose-700 hover:bg-rose-600 px-4 py-2 text-sm font-medium text-slate-100"
              >
                <PhoneOff className="w-4 h-4" /> Leave Call
              </button>
            </div>
          )}
        </div>

        {/* Raised hands queue */}
        {isConnectedHere && handsRaised.length > 0 && (
          <div className="kord-panel px-4 py-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-500">
              <Hand className="w-3.5 h-3.5" /> Raised hands ({handsRaised.length})
            </span>
            {handsRaised.map((member, index) => (
              <span
                key={member.userId}
                className="kord-chip inline-flex items-center gap-1.5 text-xs"
              >
                <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  {index + 1}
                </span>
                {member.user?.name || 'Teammate'}
              </span>
            ))}
          </div>
        )}

        {/* Connected Participants Grid */}
        <div className="kord-panel p-6 space-y-4">
          <h2 className="text-sm font-semibold">
            Currently in Voice Room ({connectedMembers.length})
          </h2>

          {connectedMembers.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              No one is connected to #{channel.name} right now. Click{' '}
              <strong>Join Voice Room</strong> to open the room.
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-4">
              {connectedMembers.map((member) => (
                <div
                  key={member.userId}
                  className={`rounded-xl border p-5 flex flex-col items-center text-center transition relative ${
                    member.speaking
                      ? 'border-emerald-500 bg-emerald-500/10'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60'
                  }`}
                >
                  {member.handRaisedAt && (
                    <span
                      className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-500"
                      title="Hand raised"
                    >
                      <Hand className="w-3 h-3" />
                    </span>
                  )}
                  <Avatar
                    src={member.user?.avatar}
                    name={member.user?.name}
                    size="xl"
                    status="online"
                  />
                  <p className="mt-3 text-sm font-semibold">{member.user?.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{member.user?.title}</p>
                  <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-slate-200 dark:bg-slate-800 px-3 py-1 text-xs">
                    {member.muted ? (
                      <>
                        <MicOff className="w-3.5 h-3.5 text-rose-700 dark:text-rose-400" />
                        <span className="text-rose-700 dark:text-rose-400">Muted</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-3.5 h-3.5 text-emerald-800 dark:text-emerald-400" />
                        <span className="text-emerald-800 dark:text-emerald-400">
                          {member.speaking ? 'Speaking' : 'Live Mic'}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Audio Device Selection */}
      <div className="kord-panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Audio Input Device</span>
        <select
          value={selectedAudioInput}
          onChange={(e) => setSelectedAudioInput(e.target.value)}
          className="kord-input max-w-xs text-xs py-2"
        >
          <option value="">Default Microphone</option>
          {mediaDevices.audioInputs.map((d, i) => (
            <option key={d.deviceId || i} value={d.deviceId}>
              {d.label || `Microphone ${i + 1}`}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
