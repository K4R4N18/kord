import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, Download, Check } from 'lucide-react';
import { resolveAssetUrl, downloadAttachment } from '../../utils/api';
import { formatDuration } from '../../utils/format';
import {
  isVoiceListened,
  markVoiceListened,
  notifyVoiceInboxChanged,
  voicePeaks,
} from '../../utils/voice';
import useVoiceSpeed from '../../hooks/useVoiceSpeed';
import VoiceWaveform from './VoiceWaveform';

/**
 * Waveform player for an async voice note.
 * Click or drag the waveform to seek, arrows to step, and cycle the speed.
 */
export default function VoiceNote({ attachment }) {
  const audioRef = useRef(null);
  const barRef = useRef(null);
  const draggingRef = useRef(false);

  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(Math.max(0, (attachment?.durationMs || 0) / 1000));
  const { speed, cycleSpeed } = useVoiceSpeed(audioRef);
  const [listened, setListened] = useState(() => isVoiceListened(attachment?.id));

  const url = resolveAssetUrl(attachment?.url);
  const peaks = voicePeaks(attachment);

  // A new attachment must not inherit the old duration, position or heard tick.
  useEffect(() => {
    setCurrent(0);
    setPlaying(false);
    setDuration(Math.max(0, (attachment?.durationMs || 0) / 1000));
    setListened(isVoiceListened(attachment?.id));
  }, [attachment?.id, attachment?.durationMs]);

  const markListened = () => {
    if (!attachment?.id || listened) return;
    markVoiceListened(attachment.id);
    setListened(true);
    notifyVoiceInboxChanged();
  };

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      audio
        .play()
        .then(() => setPlaying(true))
        .catch(() => setPlaying(false));
    } else {
      audio.pause();
      setPlaying(false);
      if (duration > 0 && audio.currentTime / duration > 0.5) markListened();
    }
  };

  const seekTo = (ratio) => {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    const next = Math.min(Math.max(ratio, 0), 1) * duration;
    audio.currentTime = next;
    setCurrent(next);
  };

  const handleSeekPoint = (event) => {
    const rect = barRef.current?.getBoundingClientRect();
    if (!rect || !rect.width) return;
    seekTo((event.clientX - rect.left) / rect.width);
  };

  const handleKeyDown = (event) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const delta = event.key === 'ArrowRight' ? 5 : -5;
      seekTo(((audioRef.current?.currentTime || 0) + delta) / (duration || 1));
    } else if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      togglePlay();
    }
  };

  const handleDownload = () => {
    downloadAttachment(attachment).catch(() => {});
  };

  const progress = duration > 0 ? Math.min(1, current / duration) : 0;

  return (
    <div className="w-full min-w-[220px] max-w-sm rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700/80 dark:bg-slate-900/90">
      <audio
        ref={audioRef}
        src={url}
        preload="metadata"
        onLoadedMetadata={(event) => {
          const value = event.currentTarget.duration;
          if (Number.isFinite(value) && value > 0) setDuration(value);
        }}
        onTimeUpdate={(event) => setCurrent(event.currentTarget.currentTime)}
        onEnded={() => {
          setPlaying(false);
          markListened();
        }}
        className="hidden"
      />

      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={togglePlay}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-brand-600 text-slate-100 transition hover:bg-brand-500"
          title={playing ? 'Pause voice note' : 'Play voice note'}
          aria-label={playing ? 'Pause voice note' : 'Play voice note'}
        >
          {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>

        <div className="min-w-0 flex-1">
          <div
            ref={barRef}
            role="slider"
            tabIndex={0}
            aria-label="Voice note waveform"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(current)}
            onPointerDown={(event) => {
              draggingRef.current = true;
              event.currentTarget.setPointerCapture?.(event.pointerId);
              handleSeekPoint(event);
            }}
            onPointerMove={(event) => {
              if (draggingRef.current) handleSeekPoint(event);
            }}
            onPointerUp={() => {
              draggingRef.current = false;
            }}
            onPointerCancel={() => {
              draggingRef.current = false;
            }}
            onKeyDown={handleKeyDown}
            className="flex h-8 w-full cursor-pointer items-center rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
          >
            <VoiceWaveform peaks={peaks} progress={progress} className="h-full w-full" />
          </div>

          <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="font-mono whitespace-nowrap">
              {formatDuration(current)} / {formatDuration(duration)}
            </span>
            <span className="inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap">
              {listened && (
                <span className="inline-flex items-center gap-0.5 text-emerald-800 dark:text-emerald-400">
                  <Check className="h-3 w-3" /> Heard
                </span>
              )}
              <button
                type="button"
                onClick={cycleSpeed}
                className="kord-chip px-1.5 py-0.5 font-mono text-[10px]"
                title="Playback speed"
              >
                {speed}×
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="rounded-md p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                title="Download voice note"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
