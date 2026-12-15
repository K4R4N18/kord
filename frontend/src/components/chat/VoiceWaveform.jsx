import React from 'react';

/**
 * SVG waveform shared by the voice-note player and the voice inbox.
 * progress is 0..1; bars before it use the active colour.
 */
export default function VoiceWaveform({
  peaks = [],
  progress = 1,
  className = '',
  activeClassName = 'fill-brand-500',
  inactiveClassName = 'fill-slate-300 dark:fill-slate-700',
}) {
  const count = Math.max(peaks.length, 1);

  return (
    <svg
      viewBox={`0 0 ${count} 100`}
      preserveAspectRatio="none"
      className={className}
      role="presentation"
      aria-hidden="true"
    >
      {peaks.map((peak, index) => {
        const played = progress > 0 && index / count < progress;
        // A quiet bar still shows a small stub so the wave stays readable.
        const height = Math.max(10, Math.min(100, (peak || 0) * 100));
        return (
          <rect
            key={index}
            x={index + 0.1}
            y={100 - height}
            width={0.8}
            height={height}
            rx={0.35}
            className={played ? activeClassName : inactiveClassName}
          />
        );
      })}
    </svg>
  );
}
