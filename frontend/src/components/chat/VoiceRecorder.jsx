import React, { useEffect } from 'react';
import { Mic, Square, X } from 'lucide-react';
import useVoiceRecorder from '../../hooks/useVoiceRecorder';
import { formatDuration } from '../../utils/format';

/**
 * Composer bar shown while a voice note is being recorded.
 * Calls onComplete({ blob, mimeType, durationMs, peaks }) with the finished clip.
 */
export default function VoiceRecorder({ onComplete, onCancel }) {
  const { recording, seconds, level, error, result, start, stop, cancel, reset } = useVoiceRecorder();

  useEffect(() => {
    start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!result) return;
    reset();
    onComplete?.(result);
  }, [result, onComplete, reset]);

  const handleCancel = () => {
    cancel();
    onCancel?.();
  };

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-slate-300 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900 px-3 py-2">
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 dark:text-rose-400">
        <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
        <Mic className="w-3.5 h-3.5" />
      </span>
      <span className="font-mono text-xs text-slate-700 dark:text-slate-200">
        {formatDuration(seconds)}
      </span>

      <div className="flex h-6 flex-1 min-w-[120px] items-end gap-[2px]">
        {Array.from({ length: 28 }).map((_, index) => {
          const wobble = 0.35 + ((index * 37) % 65) / 100;
          const height = Math.max(8, Math.min(100, level * 100 * wobble + 8));
          return (
            <span
              key={index}
              className="flex-1 rounded-full bg-brand-500/70"
              style={{ height: `${height}%` }}
            />
          );
        })}
      </div>

      {error && (
        <span className="max-w-[220px] truncate text-xs text-rose-700 dark:text-rose-400" title={error}>
          {error}
        </span>
      )}

      <button
        type="button"
        onClick={() => stop()}
        disabled={!recording}
        className="kord-btn-secondary px-2.5 py-1.5 text-xs disabled:opacity-40"
        title="Stop and attach the voice note"
      >
        <Square className="w-3.5 h-3.5" />
        Stop &amp; send
      </button>
      <button
        type="button"
        onClick={handleCancel}
        className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs text-slate-500 hover:text-rose-400"
        title="Cancel recording"
      >
        <X className="w-4 h-4" />
        Cancel
      </button>
    </div>
  );
}
