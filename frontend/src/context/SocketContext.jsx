import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { api, getToken } from '../utils/api';
import { createLevelMeter } from '../utils/audioLevel';

const SocketContext = createContext(null);

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export function SocketProvider({ children }) {
  const { user } = useAuth();
  const { addToast } = useToast();

  const socketRef = useRef(null);
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [presenceMap, setPresenceMap] = useState({}); // userId -> { status, lastSeen }
  const [typingMap, setTypingMap] = useState({}); // `${type}:${id}` -> { [userId]: userName }
  const [notifications, setNotifications] = useState([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [voiceParticipants, setVoiceParticipants] = useState({}); // channelId -> []
  const [activeVoiceChannel, setActiveVoiceChannel] = useState(null); // { channel, team, muted }

  // WebRTC Call State
  const [incomingCall, setIncomingCall] = useState(null);
  const [activeCall, setActiveCall] = useState(null); // { callId, type, scope, targetId, status, participants, startedAt }
  const [localStream, setLocalStream] = useState(null);
  const [remoteStreams, setRemoteStreams] = useState({}); // userId -> { stream, user }
  const [micMuted, setMicMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [mediaDevices, setMediaDevices] = useState({ audioInputs: [], videoInputs: [], audioOutputs: [] });
  const [selectedAudioInput, setSelectedAudioInput] = useState('');
  const [selectedVideoInput, setSelectedVideoInput] = useState('');
  const [pttEnabled, setPttEnabledState] = useState(() => {
    try {
      return window.localStorage.getItem('kord_ptt') === '1';
    } catch {
      return false;
    }
  });
  const [pttActive, setPttActive] = useState(false);

  const peerConnectionsRef = useRef(new Map()); // userId -> RTCPeerConnection
  const localStreamRef = useRef(null);
  const activeCallRef = useRef(null);
  const activeVoiceRef = useRef(null);
  const pttEnabledRef = useRef(false);
  const userRef = useRef(user);
  const incomingCallRef = useRef(null);
  const screenTrackRef = useRef(null);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    incomingCallRef.current = incomingCall;
  }, [incomingCall]);
  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);

  useEffect(() => {
    activeVoiceRef.current = activeVoiceChannel;
  }, [activeVoiceChannel]);

  useEffect(() => {
    pttEnabledRef.current = pttEnabled;
  }, [pttEnabled]);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setMediaDevices({
        audioInputs: devices.filter((d) => d.kind === 'audioinput'),
        videoInputs: devices.filter((d) => d.kind === 'videoinput'),
        audioOutputs: devices.filter((d) => d.kind === 'audiooutput'),
      });
    } catch {
      // ignore if permission not granted yet
    }
  }, []);

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const data = await api.get('/notifications');
      setNotifications(data.notifications || []);
      setUnreadNotifications(data.unreadCount || 0);
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  // Call duration timer
  useEffect(() => {
    if (!activeCall || activeCall.status !== 'active') {
      setCallSeconds(0);
      return;
    }
    const timer = setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [activeCall]);

  const closeAllPeerConnections = useCallback(() => {
    peerConnectionsRef.current.forEach((pc) => {
      try {
        pc.close();
      } catch {
        // ignore
      }
    });
    peerConnectionsRef.current.clear();
    setRemoteStreams({});
  }, []);

  const stopLocalMedia = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    setLocalStream(null);
    setScreenSharing(false);
  }, []);

  const acquireLocalMedia = useCallback(
    async ({ audio = true, video = false, audioDeviceId, videoDeviceId } = {}) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        addToast('WebRTC media devices are unavailable in this browser context.', 'info');
        return null;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: audio ? (audioDeviceId ? { deviceId: { exact: audioDeviceId } } : true) : false,
          video: video ? (videoDeviceId ? { deviceId: { exact: videoDeviceId } } : true) : false,
        });
        localStreamRef.current = stream;
        setLocalStream(stream);
        setMicMuted(false);
        setCameraOff(!video);
        await refreshDevices();
        return stream;
      } catch (err) {
        addToast(`Camera/mic unavailable (${err.message}). Continuing in listen-only mode.`, 'info');
        return null;
      }
    },
    [addToast, refreshDevices]
  );

  // Send a fresh offer after a track change so the peer picks up the new media.
  const renegotiate = useCallback(async (peers) => {
    for (const [peerId, pc] of peers) {
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socketRef.current?.emit('call:signal', {
          targetUserId: peerId,
          callId: activeCallRef.current?.callId || null,
          channelId: activeVoiceRef.current?.channel?.id || null,
          signal: { type: 'offer', sdp: offer },
        });
      } catch {
        // ignore negotiation failure for one peer
      }
    }
  }, []);

  const flushPendingIce = useCallback(async (pc) => {
    const pending = pc.pendingCandidates || [];
    pc.pendingCandidates = [];
    for (const candidate of pending) {
      try {
        await pc.addIceCandidate(candidate);
      } catch {
        // ignore a stale candidate
      }
    }
  }, []);

  const createPeerConnection = useCallback(
    (peerUserId, peerUserProfile, contextIds = {}) => {
      if (peerConnectionsRef.current.has(peerUserId)) {
        return peerConnectionsRef.current.get(peerUserId);
      }

      const pc = new RTCPeerConnection(ICE_SERVERS);
      peerConnectionsRef.current.set(peerUserId, pc);

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current);
        });
      }

      pc.onicecandidate = (evt) => {
        if (evt.candidate && socketRef.current) {
          socketRef.current.emit('call:signal', {
            targetUserId: peerUserId,
            callId: contextIds.callId || activeCallRef.current?.callId || null,
            channelId: contextIds.channelId || activeVoiceRef.current?.channel?.id || null,
            signal: { type: 'candidate', candidate: evt.candidate },
          });
        }
      };

      pc.ontrack = (evt) => {
        const [stream] = evt.streams;
        if (stream) {
          setRemoteStreams((prev) => ({
            ...prev,
            [peerUserId]: { stream, user: peerUserProfile || prev[peerUserId]?.user },
          }));
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          // Drop the dead connection so a later call builds a fresh one.
          if (peerConnectionsRef.current.get(peerUserId) === pc) {
            peerConnectionsRef.current.delete(peerUserId);
          }
          try {
            pc.close();
          } catch {
            // ignore
          }
          setRemoteStreams((prev) => {
            const copy = { ...prev };
            delete copy[peerUserId];
            return copy;
          });
        }
      };

      return pc;
    },
    []
  );

  useEffect(() => {
    if (!user?.id) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      // Drop every session-scoped piece of state on logout.
      closeAllPeerConnections();
      stopLocalMedia();
      setSocket(null);
      setConnected(false);
      setNotifications([]);
      setUnreadNotifications(0);
      setVoiceParticipants({});
      setActiveVoiceChannel(null);
      setIncomingCall(null);
      setActiveCall(null);
      setPresenceMap({});
      setTypingMap({});
      setMicMuted(false);
      setCameraOff(false);
      setScreenSharing(false);
      setCallSeconds(0);
      setPttActive(false);
      screenTrackRef.current = null;
      return;
    }

    const currentUser = userRef.current || user;

    const socketUrl = import.meta.env.VITE_SOCKET_URL || window.location.origin;
    const socket = io(socketUrl, {
      auth: { token: getToken() },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;
    setSocket(socket);

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    socket.on('user:online', ({ userId, status, lastSeen }) => {
      setPresenceMap((prev) => ({ ...prev, [userId]: { status, lastSeen } }));
    });

    socket.on('user:offline', ({ userId, status, lastSeen }) => {
      setPresenceMap((prev) => ({ ...prev, [userId]: { status, lastSeen } }));
    });

    socket.on('typing:start', ({ targetType, targetId, userId, userName }) => {
      const key = `${targetType}:${targetId}`;
      setTypingMap((prev) => ({
        ...prev,
        [key]: { ...(prev[key] || {}), [userId]: userName },
      }));
    });

    socket.on('typing:stop', ({ targetType, targetId, userId }) => {
      const key = `${targetType}:${targetId}`;
      setTypingMap((prev) => {
        const room = { ...(prev[key] || {}) };
        delete room[userId];
        return { ...prev, [key]: room };
      });
    });

    socket.on('notification:new', ({ notification }) => {
      setNotifications((prev) => [notification, ...prev]);
      setUnreadNotifications((c) => c + 1);
      addToast(notification.title, 'info');
    });

    socket.on('voice:participants', ({ channelId, members }) => {
      setVoiceParticipants((prev) => ({ ...prev, [channelId]: members }));
    });

    socket.on('voice:peer-joined', async ({ channelId, userId: peerId, user: peerProfile }) => {
      if (!activeVoiceRef.current || activeVoiceRef.current.channel.id !== channelId) return;
      if (peerId === currentUser.id) return;
      const pc = createPeerConnection(peerId, peerProfile, { channelId });
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('call:signal', {
          targetUserId: peerId,
          channelId,
          signal: { type: 'offer', sdp: offer },
        });
      } catch {
        // ignore negotiation failure
      }
    });

    socket.on('voice:peer-left', ({ userId: peerId }) => {
      const pc = peerConnectionsRef.current.get(peerId);
      if (pc) {
        pc.close();
        peerConnectionsRef.current.delete(peerId);
      }
      setRemoteStreams((prev) => {
        const copy = { ...prev };
        delete copy[peerId];
        return copy;
      });
    });

    socket.on('call:incoming', (payload) => {
      setIncomingCall(payload);
    });

    socket.on('call:accepted', async ({ callId, userId: peerId, user: peerProfile }) => {
      setActiveCall((prev) =>
        prev && prev.callId === callId
          ? {
              ...prev,
              status: 'active',
              participants: prev.participants.some((p) => p.id === peerId)
                ? prev.participants
                : [...prev.participants, peerProfile],
            }
          : prev
      );

      const pc = createPeerConnection(peerId, peerProfile, { callId });
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('call:signal', {
          targetUserId: peerId,
          callId,
          signal: { type: 'offer', sdp: offer },
        });
      } catch {
        // ignore
      }
    });

    socket.on('call:rejected', ({ callId }) => {
      if (activeCallRef.current?.callId === callId) {
        addToast('Call was declined.', 'info');
        closeAllPeerConnections();
        stopLocalMedia();
        setActiveCall(null);
      }
    });

    socket.on('call:ended', ({ callId }) => {
      // Read the incoming call from a ref: the listener keeps its first render closure.
      if (incomingCallRef.current?.callId === callId) {
        setIncomingCall(null);
      }
      if (activeCallRef.current?.callId === callId) {
        addToast('Call ended.', 'info');
        closeAllPeerConnections();
        stopLocalMedia();
        setActiveCall(null);
      }
    });

    socket.on('call:signal', async ({ fromUserId, fromUser, callId, channelId, signal }) => {
      const pc = createPeerConnection(fromUserId, fromUser, { callId, channelId });
      try {
        if (signal.type === 'offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          await flushPendingIce(pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit('call:signal', {
            targetUserId: fromUserId,
            callId,
            channelId,
            signal: { type: 'answer', sdp: answer },
          });
        } else if (signal.type === 'answer') {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          await flushPendingIce(pc);
        } else if (signal.type === 'candidate' && signal.candidate) {
          const candidate = new RTCIceCandidate(signal.candidate);
          // Candidates can arrive before the description: keep them until it lands.
          if (!pc.remoteDescription) {
            pc.pendingCandidates = [...(pc.pendingCandidates || []), candidate];
          } else {
            await pc.addIceCandidate(candidate);
          }
        }
      } catch {
        // ignore transient ICE race
      }
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setSocket(null);
    };
    // Only the user id matters: a profile edit must not rebuild the connection.
  }, [user?.id, addToast, createPeerConnection, closeAllPeerConnections, stopLocalMedia, flushPendingIce]);

  const startCall = useCallback(
    async ({ type = 'video', scope = 'dm', targetId, participants = [], title }) => {
      if (!socketRef.current || !user) return null;

      // Leave a voice room first: both features share the local media stream.
      if (activeVoiceRef.current) {
        socketRef.current.emit('channel:leave', {
          targetType: 'channel',
          targetId: activeVoiceRef.current.channel.id,
          mode: 'voice',
        });
        setActiveVoiceChannel(null);
      }

      const callId = `call_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      await acquireLocalMedia({
        audio: true,
        video: type === 'video',
        audioDeviceId: selectedAudioInput || undefined,
        videoDeviceId: selectedVideoInput || undefined,
      });

      const participantProfiles = participants.filter((p) => p && p.id !== user.id);
      setActiveCall({
        callId,
        type,
        scope,
        targetId,
        title: title || participantProfiles.map((p) => p.name).join(', ') || 'Call',
        status: 'ringing',
        participants: [user, ...participantProfiles],
        startedAt: Date.now(),
      });

      socketRef.current.emit('call:initiate', {
        callId,
        type,
        scope,
        targetId,
        participantIds: participantProfiles.map((p) => p.id),
      });

      return callId;
    },
    [user, acquireLocalMedia, selectedAudioInput, selectedVideoInput]
  );

  const acceptIncomingCall = useCallback(async () => {
    if (!incomingCall || !socketRef.current || !user) return;
    await acquireLocalMedia({
      audio: true,
      video: incomingCall.type === 'video',
      audioDeviceId: selectedAudioInput || undefined,
      videoDeviceId: selectedVideoInput || undefined,
    });

    setActiveCall({
      callId: incomingCall.callId,
      type: incomingCall.type,
      scope: incomingCall.scope,
      targetId: incomingCall.targetId,
      title: incomingCall.caller?.name || 'Incoming Call',
      status: 'active',
      participants: [incomingCall.caller, user].filter(Boolean),
      startedAt: Date.now(),
    });

    socketRef.current.emit('call:accepted', { callId: incomingCall.callId });
    setIncomingCall(null);
  }, [incomingCall, user, acquireLocalMedia, selectedAudioInput, selectedVideoInput]);

  const rejectIncomingCall = useCallback(() => {
    if (!incomingCall || !socketRef.current) return;
    socketRef.current.emit('call:rejected', { callId: incomingCall.callId });
    setIncomingCall(null);
  }, [incomingCall]);

  const endCall = useCallback(() => {
    if (activeCallRef.current && socketRef.current) {
      socketRef.current.emit('call:ended', { callId: activeCallRef.current.callId });
    }
    closeAllPeerConnections();
    stopLocalMedia();
    setActiveCall(null);
  }, [closeAllPeerConnections, stopLocalMedia]);

  // One place that opens or closes the mic track and tells the voice room.
  const applyMicState = useCallback((transmitting) => {
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = transmitting;
      });
    }
    setMicMuted(!transmitting);
    if (activeVoiceRef.current && socketRef.current) {
      socketRef.current.emit('voice:mute', {
        channelId: activeVoiceRef.current.channel.id,
        muted: !transmitting,
      });
      setActiveVoiceChannel((prev) => (prev ? { ...prev, muted: !transmitting } : prev));
    }
  }, []);

  const toggleMic = useCallback(() => {
    // A manual mic click wins: leave push-to-talk so the two modes cannot fight.
    const wasPtt = pttEnabledRef.current;
    if (wasPtt) {
      pttEnabledRef.current = false;
      setPttEnabledState(false);
      try {
        window.localStorage.setItem('kord_ptt', '0');
      } catch {
        // ignore storage limits
      }
    }
    setPttActive(false);
    // Push-to-talk keeps the mic closed, so a click there opens it for normal use.
    applyMicState(wasPtt ? true : micMuted);
  }, [micMuted, applyMicState]);

  // Push-to-talk: only the mic track is toggled, the peer connection stays intact.
  const setMicTransmitting = useCallback(
    (transmitting) => {
      setPttActive(transmitting);
      applyMicState(transmitting);
    },
    [applyMicState]
  );

  const startTalking = useCallback(() => setMicTransmitting(true), [setMicTransmitting]);
  const stopTalking = useCallback(() => setMicTransmitting(false), [setMicTransmitting]);

  const setPttEnabled = useCallback(
    (next) => {
      const value = Boolean(next);
      setPttEnabledState(value);
      try {
        window.localStorage.setItem('kord_ptt', value ? '1' : '0');
      } catch {
        // ignore storage limits
      }
      // The mic is closed while push-to-talk is on, so a stray hot mic cannot leak audio.
      setMicTransmitting(false);
    },
    [setMicTransmitting]
  );

  const raiseHand = useCallback(() => {
    const channel = activeVoiceRef.current?.channel;
    if (!channel || !socketRef.current) return;
    socketRef.current.emit('voice:hand', { channelId: channel.id, raised: true });
  }, []);

  const lowerHand = useCallback(() => {
    const channel = activeVoiceRef.current?.channel;
    if (!channel || !socketRef.current) return;
    socketRef.current.emit('voice:hand', { channelId: channel.id, raised: false });
  }, []);

  const handsRaised = useMemo(() => {
    const channel = activeVoiceChannel?.channel;
    if (!channel) return [];
    const members = voiceParticipants[channel.id] || [];
    return members
      .filter((member) => Boolean(member.handRaisedAt))
      .sort((a, b) => a.handRaisedAt - b.handRaisedAt);
  }, [voiceParticipants, activeVoiceChannel]);

  const myHandRaised = handsRaised.some((member) => member.userId === user?.id);

  // Report real speech so teammates see the speaking indicator.
  useEffect(() => {
    const channelId = activeVoiceChannel?.channel?.id;
    if (!channelId || !localStream || micMuted) return undefined;
    const meter = createLevelMeter(localStream);
    if (!meter) return undefined;

    let last = false;
    const timer = setInterval(() => {
      const speaking = meter.read() > 0.02;
      if (speaking !== last) {
        last = speaking;
        socketRef.current?.emit('voice:speaking', { channelId, speaking });
      }
    }, 400);

    return () => {
      clearInterval(timer);
      // Tell the room this user stopped speaking, otherwise the emerald ring sticks.
      if (last) socketRef.current?.emit('voice:speaking', { channelId, speaking: false });
      meter.stop();
    };
  }, [activeVoiceChannel?.channel?.id, localStream, micMuted]);

  // Switching an input device mid-call swaps the live track on every peer connection.
  useEffect(() => {
    if (!selectedAudioInput || !localStreamRef.current) return undefined;
    let cancelled = false;

    (async () => {
      try {
        const nextStream = await navigator.mediaDevices.getUserMedia({
          audio: { deviceId: { exact: selectedAudioInput } },
        });
        const nextTrack = nextStream.getAudioTracks()[0];
        if (cancelled || !nextTrack) {
          nextStream.getTracks().forEach((t) => t.stop());
          return;
        }
        const stream = localStreamRef.current;
        stream.getAudioTracks().forEach((track) => {
          track.stop();
          stream.removeTrack(track);
        });
        stream.addTrack(nextTrack);
        peerConnectionsRef.current.forEach((pc) => {
          const sender = pc.getSenders().find((s) => s.track?.kind === 'audio');
          if (sender) sender.replaceTrack(nextTrack).catch(() => {});
          else pc.addTrack(nextTrack, stream);
        });
        setLocalStream(new MediaStream(stream.getTracks()));
      } catch {
        // keep the current device when the switch fails
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selectedAudioInput]);

  // The same swap for the camera while a video call is running.
  useEffect(() => {
    if (!selectedVideoInput || !localStreamRef.current) return undefined;
    if (!localStreamRef.current.getVideoTracks().length) return undefined;
    let cancelled = false;

    (async () => {
      try {
        const nextStream = await navigator.mediaDevices.getUserMedia({
          video: { deviceId: { exact: selectedVideoInput } },
        });
        const nextTrack = nextStream.getVideoTracks()[0];
        if (cancelled || !nextTrack) {
          nextStream.getTracks().forEach((t) => t.stop());
          return;
        }
        const stream = localStreamRef.current;
        stream.getVideoTracks().forEach((track) => {
          track.stop();
          stream.removeTrack(track);
        });
        stream.addTrack(nextTrack);
        peerConnectionsRef.current.forEach((pc) => {
          const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
          if (sender) sender.replaceTrack(nextTrack).catch(() => {});
          else pc.addTrack(nextTrack, stream);
        });
        setLocalStream(new MediaStream(stream.getTracks()));
      } catch {
        // keep the current camera when the switch fails
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selectedVideoInput]);

  const restoreCameraTrack = useCallback(async () => {
    if (cameraOff) return;
    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: selectedVideoInput ? { deviceId: { exact: selectedVideoInput } } : true,
      });
      const camTrack = camStream.getVideoTracks()[0];
      if (!camTrack) return;
      for (const pc of peerConnectionsRef.current.values()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) await sender.replaceTrack(camTrack);
      }
      if (localStreamRef.current) {
        const audio = localStreamRef.current.getAudioTracks();
        localStreamRef.current = new MediaStream([...audio, camTrack]);
        setLocalStream(localStreamRef.current);
      }
    } catch {
      // stay on audio when the camera cannot be reopened
    }
  }, [cameraOff, selectedVideoInput]);

  const stopScreenShare = useCallback(async () => {
    const screenTrack = screenTrackRef.current;
    screenTrackRef.current = null;
    if (screenTrack) {
      screenTrack.onended = null;
      screenTrack.stop();
    }
    setScreenSharing(false);
    await restoreCameraTrack();
  }, [restoreCameraTrack]);

  const toggleCamera = useCallback(async () => {
    if (!localStreamRef.current) return;
    const videoTracks = localStreamRef.current.getVideoTracks();
    if (videoTracks.length === 0 && cameraOff) {
      try {
        const extra = await navigator.mediaDevices.getUserMedia({
          video: selectedVideoInput ? { deviceId: { exact: selectedVideoInput } } : true,
        });
        const newTrack = extra.getVideoTracks()[0];
        if (!newTrack) return;
        const stream = localStreamRef.current;
        stream.addTrack(newTrack);
        const added = [];
        for (const [peerId, pc] of peerConnectionsRef.current.entries()) {
          const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
          if (sender) await sender.replaceTrack(newTrack);
          else {
            pc.addTrack(newTrack, stream);
            added.push([peerId, pc]);
          }
        }
        // Peers need a new offer before they can receive a track that did not exist.
        if (added.length) await renegotiate(added);
        setLocalStream(new MediaStream(stream.getTracks()));
        setCameraOff(false);
      } catch {
        addToast('Camera unavailable.', 'info');
      }
      return;
    }
    const nextOff = !cameraOff;
    videoTracks.forEach((t) => {
      t.enabled = !nextOff;
    });
    setCameraOff(nextOff);
  }, [cameraOff, selectedVideoInput, renegotiate, addToast]);

  const toggleScreenShare = useCallback(async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      addToast('Screen sharing is not supported in this browser.', 'error');
      return;
    }
    if (screenSharing) {
      await stopScreenShare();
      return;
    }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const screenTrack = displayStream.getVideoTracks()[0];
      if (!screenTrack) return;
      screenTrackRef.current = screenTrack;
      screenTrack.onended = () => {
        stopScreenShare();
      };

      const added = [];
      for (const [peerId, pc] of peerConnectionsRef.current.entries()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) await sender.replaceTrack(screenTrack);
        else {
          pc.addTrack(screenTrack, displayStream);
          added.push([peerId, pc]);
        }
      }
      if (added.length) await renegotiate(added);

      const audioTracks = localStreamRef.current ? localStreamRef.current.getAudioTracks() : [];
      localStreamRef.current = new MediaStream([...audioTracks, screenTrack]);
      setLocalStream(localStreamRef.current);
      setScreenSharing(true);
    } catch {
      addToast('Screen share cancelled.', 'info');
    }
  }, [screenSharing, stopScreenShare, renegotiate, addToast]);

  const joinVoiceChannel = useCallback(
    async (team, channel) => {
      const socket = socketRef.current;
      if (!socket) return;
      if (activeVoiceRef.current?.channel?.id === channel.id) return;

      // Voice and calls share one media pipeline, so close a live call first.
      if (activeCallRef.current) endCall();

      if (activeVoiceRef.current) {
        socket.emit('channel:leave', {
          targetType: 'channel',
          targetId: activeVoiceRef.current.channel.id,
          mode: 'voice',
        });
        closeAllPeerConnections();
        stopLocalMedia();
      }
      await acquireLocalMedia({
        audio: true,
        video: false,
        audioDeviceId: selectedAudioInput || undefined,
      });
      setActiveVoiceChannel({ team, channel, muted: false });
      setMicMuted(false);

      socket.emit(
        'channel:join',
        { targetType: 'channel', targetId: channel.id, mode: 'voice' },
        (result) => {
          // Mute only after the server put this socket in the room, otherwise it is lost.
          if (result?.error || !pttEnabledRef.current) return;
          localStreamRef.current?.getAudioTracks().forEach((track) => {
            track.enabled = false;
          });
          setMicMuted(true);
          setActiveVoiceChannel((prev) =>
            prev && prev.channel.id === channel.id ? { ...prev, muted: true } : prev
          );
          socket.emit('voice:mute', { channelId: channel.id, muted: true });
        }
      );
    },
    [acquireLocalMedia, closeAllPeerConnections, stopLocalMedia, selectedAudioInput, endCall]
  );

  const leaveVoiceChannel = useCallback(() => {
    if (!activeVoiceRef.current || !socketRef.current) return;
    socketRef.current.emit('channel:leave', {
      targetType: 'channel',
      targetId: activeVoiceRef.current.channel.id,
      mode: 'voice',
    });
    closeAllPeerConnections();
    stopLocalMedia();
    setActiveVoiceChannel(null);
  }, [closeAllPeerConnections, stopLocalMedia]);

  const markNotificationRead = useCallback(
    async (id) => {
      try {
        await api.patch(`/notifications/${id}/read`);
        // Only a notification that was actually unread lowers the badge.
        const target = notifications.find((n) => n.id === id);
        setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
        if (target && !target.read) setUnreadNotifications((c) => Math.max(0, c - 1));
      } catch {
        // ignore
      }
    },
    [notifications]
  );

  const markAllNotificationsRead = useCallback(async () => {
    try {
      await api.post('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadNotifications(0);
    } catch {
      // ignore
    }
  }, []);

  // A stable value keeps every consumer from re-rendering when nothing it uses changed.
  const value = useMemo(
    () => ({
      socket,
      connected,
      presenceMap,
      typingMap,
      notifications,
      unreadNotifications,
      fetchNotifications,
      markNotificationRead,
      markAllNotificationsRead,
      voiceParticipants,
      activeVoiceChannel,
      joinVoiceChannel,
      leaveVoiceChannel,
      incomingCall,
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
      acceptIncomingCall,
      rejectIncomingCall,
      endCall,
      toggleMic,
      toggleCamera,
      toggleScreenShare,
      pttEnabled,
      setPttEnabled,
      pttActive,
      startTalking,
      stopTalking,
      raiseHand,
      lowerHand,
      handsRaised,
      myHandRaised,
    }),
    [
      socket,
      connected,
      presenceMap,
      typingMap,
      notifications,
      unreadNotifications,
      fetchNotifications,
      markNotificationRead,
      markAllNotificationsRead,
      voiceParticipants,
      activeVoiceChannel,
      joinVoiceChannel,
      leaveVoiceChannel,
      incomingCall,
      activeCall,
      localStream,
      remoteStreams,
      micMuted,
      cameraOff,
      screenSharing,
      callSeconds,
      mediaDevices,
      selectedAudioInput,
      selectedVideoInput,
      refreshDevices,
      startCall,
      acceptIncomingCall,
      rejectIncomingCall,
      endCall,
      toggleMic,
      toggleCamera,
      toggleScreenShare,
      pttEnabled,
      setPttEnabled,
      pttActive,
      startTalking,
      stopTalking,
      raiseHand,
      lowerHand,
      handsRaised,
      myHandRaised,
    ]
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  return useContext(SocketContext);
}
