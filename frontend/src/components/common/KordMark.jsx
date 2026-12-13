import React from 'react';

const SIZES = {
  sm: { box: 'h-7 w-7', glyph: 'h-4 w-4' },
  md: { box: 'h-8 w-8', glyph: 'h-4 w-4' },
  lg: { box: 'h-10 w-10', glyph: 'h-5 w-5' },
  xl: { box: 'h-12 w-12', glyph: 'h-6 w-6' },
};

export default function KordMark({ size = 'md', className = '' }) {
  const scale = SIZES[size] || SIZES.md;

  return (
    <span
      className={`grid ${scale.box} shrink-0 place-items-center rounded-md border border-slate-300 text-slate-900 dark:border-white/15 dark:text-paper ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        className={scale.glyph}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M7 5v14" />
        <path d="M17 5l-7 7 7 7" />
      </svg>
    </span>
  );
}
