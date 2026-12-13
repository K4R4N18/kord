import React from 'react';

/** Small monogram avatar used by the landing page previews. */
export default function LandingAvatar({ initials, size = 'sm' }) {
  const dims = size === 'sm' ? 'h-7 w-7 text-[10px]' : 'h-9 w-9 text-[11px]';
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.05] font-mono ${dims} text-paper-200`}
    >
      {initials}
    </span>
  );
}
