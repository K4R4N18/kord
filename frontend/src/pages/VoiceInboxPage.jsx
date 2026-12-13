import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Mic, Play, Pause, CheckCheck, RefreshCw, MoreHorizontal } from 'lucide-react';
import { api, resolveAssetUrl } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { formatDuration, formatRelativeTime } from '../utils/format';
import {
  getListenedIds,
  markVoiceListened,
  notifyVoiceInboxChanged,
  voicePeaks,
} from '../utils/voice';
import useVoiceSpeed from '../hooks/useVoiceSpeed';
import Avatar from '../components/common/Avatar';
import VoiceWaveform from '../components/chat/VoiceWaveform';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'teams', label: 'Teams' },
  { id: 'dms', label: 'DMs' },
];

export default function VoiceInboxPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const { setRightPanelContext } = useWorkspace();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [playingId, setPlayingId] = useState(null);
  const [queue, setQueue] = useState([]);
  const [version, setVersion] = useState(0);

  const audioRef = useRef(null);
  const currentItemRef = useRef(null);
  const { speed, cycleSpeed } = useVoiceSpeed(audioRef);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/voice/inbox?limit=50');
      setItems(res.items || []);
      notifyVoiceInboxChanged();
    } catch (err) {
      addToast(err.message || 'Could not load the voice inbox.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    // The inbox is not a chat, so the right-hand details panel has nothing to show.
    setRightPanelContext(null);
    load();
  }, [load, setRightPanelContext]);

  const scoped = useMemo(() => {
    if (filter === 'teams') return items.filter((item) => item.targetType === 'channel');
    if (filter === 'dms') return items.filter((item) => item.targetType === 'dm' || item.targetType === 'group');
    return items;
  }, [items, filter]);

  const played = useMemo(() => new Set(getListenedIds()), [version]);

  const unheard = useMemo(
    () => scoped.filter((item) => item.sender?.id !== user?.id && !played.has(item.attachment?.id)),
    [scoped, played, user?.id]
  );

  const playItem = useCallback(
    (item, queueIds) => {
      const audio = audioRef.current;
      if (!audio || !item?.attachment?.url) return;
      currentItemRef.current = item;
      setQueue(queueIds || [item.messageId]);
      setPlayingId(item.messageId);
      audio.src = resolveAssetUrl(item.attachment.url);
      audio.playbackRate = speed;
      audio.play().catch((err) => {
        // A new source aborts the previous play() call; that is not an error.
        if (err?.name === 'AbortError') return;
        setPlayingId(null);
        addToast('Could not play this voice note.', 'error');
      });
    },
    [speed, addToast]
  );

  const handleEnded = () => {
    const finished = currentItemRef.current;
    if (finished?.attachment?.id) markVoiceListened(finished.attachment.id);
    setVersion((value) => value + 1);
    notifyVoiceInboxChanged();

    const index = finished ? queue.indexOf(finished.messageId) : -1;
    const nextId = index >= 0 ? queue[index + 1] : null;
    const nextItem = nextId ? items.find((item) => item.messageId === nextId) : null;
    if (nextItem) {
      playItem(nextItem, queue);
      return;
    }
    setPlayingId(null);
    setQueue([]);
  };

  const toggleItem = (item) => {
    const audio = audioRef.current;
    if (!audio) return;
    const isCurrent = currentItemRef.current?.messageId === item.messageId;

    if (isCurrent && !audio.paused) {
      audio.pause();
      setPlayingId(null);
      setQueue([]);
      return;
    }
    if (isCurrent) {
      setQueue([item.messageId]);
      setPlayingId(item.messageId);
      audio.playbackRate = speed;
      audio.play().catch(() => {
        setPlayingId(null);
        addToast('Could not play this voice note.', 'error');
      });
      return;
    }
    playItem(item, [item.messageId]);
  };

  const playAll = () => {
    if (!unheard.length) return;
    playItem(unheard[0], unheard.map((item) => item.messageId));
  };

  const markAllHeard = () => {
    unheard.forEach((item) => markVoiceListened(item.attachment?.id));
    setVersion((value) => value + 1);
    notifyVoiceInboxChanged();
  };

  return (
    <div className="h-full overflow-y-auto p-5 sm:p-8 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-display text-[1.9rem] leading-none tracking-[-0.02em]">Voice inbox</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Every unheard voice note from your channels, groups and DMs, ready to play back to back.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={cycleSpeed} className="kord-chip font-mono text-xs" title="Playback speed">
            {speed}×
          </button>
          <button
            type="button"
            onClick={playAll}
            disabled={unheard.length === 0}
            className="kord-btn-primary text-xs disabled:opacity-40"
          >
            <Play className="w-3.5 h-3.5" />
            Play all {unheard.length > 0 ? `(${unheard.length})` : ''}
          </button>
          <button
            type="button"
            onClick={markAllHeard}
            disabled={unheard.length === 0}
            className="kord-btn-secondary text-xs disabled:opacity-40"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            Mark all heard
          </button>
          <button
            type="button"
            onClick={load}
            className="kord-btn-secondary text-xs"
            title="Refresh voice inbox"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {FILTERS.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => setFilter(option.id)}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
              filter === option.id
                ? 'border-brand-500/50 bg-brand-600/15 text-brand-700 dark:text-brand-300'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            {option.label}
          </button>
        ))}
        <span className="ml-auto text-xs text-slate-500 dark:text-slate-400">
          {unheard.length} unheard · {scoped.length} total
        </span>
      </div>

      <div className="kord-panel divide-y divide-slate-200 dark:divide-slate-800">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Loading voice notes...
          </div>
        ) : scoped.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-10 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400">
              <Mic className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold">No voice notes yet</p>
            <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">
              Record one with the microphone button in any chat. It will show up here with a waveform.
            </p>
          </div>
        ) : (
          scoped.map((item) => {
            const heard = played.has(item.attachment?.id);
            const isPlaying = playingId === item.messageId;
            return (
              <div key={item.messageId} className="flex items-center gap-3 px-4 py-3">
                <Avatar src={item.sender?.avatar} name={item.sender?.name} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-semibold">{item.sender?.name || 'Teammate'}</p>
                    <span className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      in {item.targetLabel}
                    </span>
                    <span className="ml-auto shrink-0 text-[11px] text-slate-500 dark:text-slate-400">
                      {formatRelativeTime(item.createdAt)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-3">
                    <VoiceWaveform
                      peaks={voicePeaks(item.attachment, 32)}
                      progress={0}
                      className="h-6 w-24"
                      inactiveClassName="bg-slate-300 dark:bg-slate-600"
                    />
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {formatDuration((item.attachment?.durationMs || 0) / 1000)}
                    </span>
                    {heard ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-800 dark:text-emerald-400">
                        <CheckCheck className="h-3 w-3" /> Heard
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-500">
                        <MoreHorizontal className="h-3 w-3" /> New
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleItem(item)}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-brand-600 text-slate-100 transition hover:bg-brand-500"
                  title={isPlaying ? 'Pause' : 'Play'}
                  aria-label={isPlaying ? 'Pause voice note' : 'Play voice note'}
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>
              </div>
            );
          })
        )}
      </div>

      <audio ref={audioRef} onEnded={handleEnded} className="hidden" />
    </div>
  );
}
