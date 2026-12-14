import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  PhoneOff,
  Phone,
  Users,
  Clock,
  SlidersHorizontal,
} from 'lucide-react';
import { useSocket } from '../context/SocketContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useAuth } from '../context/AuthContext';
import { api } from '../utils/api';
import { formatDuration, formatRelativeTime } from '../utils/format';
import usePushToTalk from '../hooks/usePushToTalk';
import Avatar from '../components/common/Avatar';

function VideoTile({ stream, user, label, muted = false, large = false }) {
  const videoRef = useRef(null);
  const [hasVideo, setHasVideo] = useState(false);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
    if (!stream) {
      setHasVideo(false);
      return undefined;
    }

    // enabled/muted track changes do not re-render the parent, so watch them here.
    const check = () =>
      setHasVideo(
        stream.getVideoTracks().some((t) => t.enabled && t.readyState === 'live')
      );
    check();
    const tracks = stream.getVideoTracks();
    tracks.forEach((t) => {
      t.addEventListener('mute', check);
      t.addEventListener('unmute', check);
    });
    const timer = setInterval(check, 1000);
    return () => {
      clearInterval(timer);
      tracks.forEach((t) => {
        t.removeEventListener('mute', check);
        t.removeEventListener('unmute', check);
      });
    };
  }, [stream]);

  return (
    <div
      className={`relative rounded-xl overflow-hidden border border-slate-700/80 bg-slate-900 flex items-center justify-center ${
        large ? 'min-h-[320px] sm:min-h-[420px]' : 'h-40 sm:h-48'
      }`}
    >
      {stream ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={muted}
          className={`w-full h-full object-cover ${hasVideo ? 'block' : 'hidden'}`}
        />
      ) : null}

      {!hasVideo && (
        <div className="flex flex-col items-center justify-center p-4 text-center">
          <Avatar src={user?.avatar} name={user?.name || label} size="xl" />
          <p className="mt-3 text-sm font-semibold text-slate-100">{user?.name || label}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Audio active / camera off</p>
        </div>
      )}

      <div className="absolute bottom-3 left-3 rounded-md bg-slate-950/80  px-2.5 py-1 text-xs text-slate-100 font-medium">
        {label || user?.name || 'Participant'}
      </div>
    </div>
  );
}

export default function CallInterfacePage() {
  const { callId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { conversations, groups, setRightPanelContext } = useWorkspace();
  const {
    activeCall,
    localStream,
    remoteStreams,
    micMuted,
    cameraOff,
    screenSharing,
    callSeconds,
    mediaDevices,
    selectedAudioInput,
    setSelectedAudioInput,
    selectedVideoInput,
    setSelectedVideoInput,
    refreshDevices,
    startCall,
    endCall,
    toggleMic,
    toggleCamera,
    toggleScreenShare,
    pttEnabled,
    setPttEnabled,
    pttActive,
    startTalking,
    stopTalking,
  } = useSocket();

  const [callHistory, setCallHistory] = useState([]);
  const [historyError, setHistoryError] = useState(false);
  const [devicesOpen, setDevicesOpen] = useState(false);

  usePushToTalk({
    enabled: pttEnabled,
    active: Boolean(activeCall),
    onStart: startTalking,
    onStop: stopTalking,
  });

  useEffect(() => {
    setRightPanelContext(null);
    refreshDevices();
    api
      .get('/calls')
      .then((res) => {
        setCallHistory(res.calls || []);
        setHistoryError(false);
      })
      .catch(() => setHistoryError(true));
  }, [setRightPanelContext, refreshDevices, activeCall]);

  const remoteEntries = Object.entries(remoteStreams);

  // If no live call matches (e.g. /app/call/history), render Call Launcher & History
  // `/app/calls` and the old `/app/call/history` both show the launcher and history.
  if (!activeCall || !callId || callId === 'history') {
    return (
      <div className="h-full overflow-y-auto p-5 sm:p-8 space-y-6">
        <div>
          <h1 className="font-display text-[1.9rem] leading-none tracking-[-0.02em]">
            Call center
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Launch a peer-to-peer WebRTC audio, video, or screen-share session with any teammate or group.
          </p>
          {historyError && (
            <p className="mt-2 text-xs text-rose-700 dark:text-rose-400">
              Could not load call history. Reload the page to try again.
            </p>
          )}
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <div className="kord-panel p-5 space-y-3">
            <h2 className="text-sm font-semibold">Start 1:1 Call</h2>
            <div className="space-y-2">
              {conversations.map((conv) => (
                <div
                  key={conv.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar src={conv.peer?.avatar} name={conv.peer?.name} size="sm" status={conv.peer?.status} />
                    <span className="text-sm font-medium truncate">{conv.peer?.name}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const id = await startCall({
                          type: 'audio',
                          scope: 'dm',
                          targetId: conv.id,
                          participants: [conv.peer],
                          title: conv.peer?.name,
                        });
                        if (id) navigate(`/app/call/${id}`);
                      }}
                      className="kord-btn-secondary text-xs py-1.5 px-2.5"
                    >
                      <Phone className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" /> Audio
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const id = await startCall({
                          type: 'video',
                          scope: 'dm',
                          targetId: conv.id,
                          participants: [conv.peer],
                          title: conv.peer?.name,
                        });
                        if (id) navigate(`/app/call/${id}`);
                      }}
                      className="kord-btn-primary text-xs py-1.5 px-2.5"
                    >
                      <Video className="w-3.5 h-3.5" /> Video
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="kord-panel p-5 space-y-3">
            <h2 className="text-sm font-semibold">Start Group Call</h2>
            <div className="space-y-2">
              {groups.map((grp) => (
                <div
                  key={grp.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar src={grp.avatar} name={grp.name} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{grp.name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{grp.members?.length || 0} members</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const id = await startCall({
                          type: 'audio',
                          scope: 'group',
                          targetId: grp.id,
                          participants: grp.memberProfiles || [],
                          title: grp.name,
                        });
                        if (id) navigate(`/app/call/${id}`);
                      }}
                      className="kord-btn-secondary text-xs py-1.5 px-2.5"
                    >
                      <Phone className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" /> Audio
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const id = await startCall({
                          type: 'video',
                          scope: 'group',
                          targetId: grp.id,
                          participants: grp.memberProfiles || [],
                          title: grp.name,
                        });
                        if (id) navigate(`/app/call/${id}`);
                      }}
                      className="kord-btn-primary text-xs py-1.5 px-2.5"
                    >
                      <Video className="w-3.5 h-3.5" /> Video
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Recent Call History */}
        <div className="kord-panel p-5 space-y-3">
          <h2 className="text-sm font-semibold">Recent Call History</h2>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {callHistory.map((c) => (
              <div key={c.id} className="py-3 flex items-center justify-between text-xs">
                <div className="flex items-center gap-3">
                  {c.type === 'video' ? (
                    <Video className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                  ) : (
                    <Phone className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  )}
                  <div>
                    <p className="font-semibold">
                      {c.initiator?.name} ({c.scope.toUpperCase()} {c.type})
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      Status: {c.status} • {formatRelativeTime(c.startedAt)}
                    </p>
                  </div>
                </div>
                <span className="text-slate-500 dark:text-slate-400 font-mono">
                  {c.durationSeconds ? formatDuration(c.durationSeconds) : '—'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="dark h-full flex flex-col bg-slate-950 text-slate-100 p-4 sm:p-6 gap-4">
      {/* Top Call Bar */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold">{activeCall.title}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
            <Clock className="w-3.5 h-3.5" />
            {activeCall.status === 'active' ? formatDuration(callSeconds) : 'Ringing peers...'}
            <span>•</span>
            <Users className="w-3.5 h-3.5" />
            {activeCall.participants?.length || 1} participant(s)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPttEnabled(!pttEnabled)}
            className={`kord-btn-secondary text-xs ${
              pttEnabled ? 'border-emerald-500/40 text-emerald-800 dark:text-emerald-400' : ''
            }`}
            title="When on, hold Space to transmit"
          >
            <Mic className="w-3.5 h-3.5" />
            {pttActive ? 'Talking…' : pttEnabled ? 'Push to talk: on' : 'Push to talk: off'}
          </button>
          <button
            type="button"
            onClick={() => setDevicesOpen((d) => !d)}
            className="kord-btn-secondary text-xs"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" /> Devices
          </button>
        </div>
      </div>

      {devicesOpen && (
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 grid sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block text-slate-500 dark:text-slate-400 mb-1">Microphone</label>
            <select
              value={selectedAudioInput}
              onChange={(e) => setSelectedAudioInput(e.target.value)}
              className="kord-input text-xs py-2"
            >
              <option value="">Default Microphone</option>
              {mediaDevices.audioInputs.map((d, i) => (
                <option key={d.deviceId || i} value={d.deviceId}>
                  {d.label || `Microphone ${i + 1}`}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-slate-500 dark:text-slate-400 mb-1">Camera</label>
            <select
              value={selectedVideoInput}
              onChange={(e) => setSelectedVideoInput(e.target.value)}
              className="kord-input text-xs py-2"
            >
              <option value="">Default Camera</option>
              {mediaDevices.videoInputs.map((d, i) => (
                <option key={d.deviceId || i} value={d.deviceId}>
                  {d.label || `Camera ${i + 1}`}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Large Primary Stage + Participant Tiles */}
      <div className="flex-1 min-h-0 flex flex-col gap-4 overflow-y-auto">
        {remoteEntries.length > 0 ? (
          <>
            <VideoTile
              large
              stream={remoteEntries[0][1].stream}
              user={remoteEntries[0][1].user}
              label={remoteEntries[0][1].user?.name || 'Remote Peer'}
            />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <VideoTile
                stream={localStream}
                user={user}
                label={`${user?.name} (You)${screenSharing ? ' • Screen' : ''}`}
                muted
              />
              {remoteEntries.slice(1).map(([uid, item]) => (
                <VideoTile
                  key={uid}
                  stream={item.stream}
                  user={item.user}
                  label={item.user?.name || 'Peer'}
                />
              ))}
            </div>
          </>
        ) : (
          <div className="grid lg:grid-cols-3 gap-4 flex-1 items-center">
            <div className="lg:col-span-2">
              <VideoTile
                large
                stream={localStream}
                user={user}
                label={`${user?.name} (You)${screenSharing ? ' • Screen' : ''}`}
                muted
              />
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Call Participants
              </h3>
              {(activeCall.participants || []).map((p) => (
                <div key={p.id} className="flex items-center gap-3">
                  <Avatar src={p.avatar} name={p.name} size="sm" status="online" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">
                      {p.name} {p.id === user?.id ? '(You)' : ''}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {p.id === user?.id ? 'Connected' : 'Waiting for WebRTC peer answer...'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Control Bar */}
      <div className="flex items-center justify-center gap-3 pt-2">
        <button
          type="button"
          onClick={toggleMic}
          className={`h-12 w-12 rounded-full flex items-center justify-center transition ${
            micMuted ? 'bg-rose-600 text-slate-100' : 'bg-slate-800 hover:bg-slate-700 text-slate-100'
          }`}
          title={micMuted ? 'Unmute microphone' : 'Mute microphone'}
        >
          {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={toggleCamera}
          className={`h-12 w-12 rounded-full flex items-center justify-center transition ${
            cameraOff ? 'bg-rose-600 text-slate-100' : 'bg-slate-800 hover:bg-slate-700 text-slate-100'
          }`}
          title={cameraOff ? 'Turn camera on' : 'Turn camera off'}
        >
          {cameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={toggleScreenShare}
          className={`h-12 px-5 rounded-full flex items-center gap-2 text-xs font-medium transition ${
            screenSharing
              ? 'bg-paper text-slate-950'
              : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
          }`}
          title="Share screen"
        >
          <MonitorUp className="w-4 h-4" />
          {screenSharing ? 'Stop Sharing' : 'Share Screen'}
        </button>

        <button
          type="button"
          onClick={() => {
            endCall();
            navigate('/app');
          }}
          className="h-12 px-6 rounded-full bg-rose-700 hover:bg-rose-600 text-slate-100 font-medium flex items-center gap-2 shadow-lg transition"
          title="End call"
        >
          <PhoneOff className="w-5 h-5" /> End
        </button>
      </div>
    </div>
  );
}
