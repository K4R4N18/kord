import React from 'react';

const SIZES = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base',
  xl: 'w-16 h-16 text-lg',
};

const DOT_SIZES = {
  xs: 'w-2 h-2 border',
  sm: 'w-2.5 h-2.5 border-2',
  md: 'w-3 h-3 border-2',
  lg: 'w-3.5 h-3.5 border-2',
  xl: 'w-4 h-4 border-2',
};

export default function Avatar({ src, name = 'User', size = 'md', status, className = '' }) {
  const initials = String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'U';

  const statusColor =
    status === 'online'
      ? 'bg-emerald-500'
      : status === 'away'
      ? 'bg-amber-400'
      : 'bg-slate-500';

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {src ? (
        <img
          src={src}
          alt={name}
          className={`${SIZES[size] || SIZES.md} rounded-full object-cover bg-slate-100 dark:bg-white/[0.06] ring-1 ring-slate-200 dark:ring-white/10`}
        />
      ) : (
        <div
          className={`${SIZES[size] || SIZES.md} rounded-full bg-slate-100 text-slate-600 font-mono font-medium flex items-center justify-center ring-1 ring-slate-200 dark:bg-white/[0.06] dark:text-slate-200 dark:ring-white/10`}
        >
          {initials}
        </div>
      )}

      {status && (
        <span
          title={status}
          className={`absolute -bottom-0.5 -right-0.5 ${DOT_SIZES[size] || DOT_SIZES.md} ${statusColor} rounded-full border-white dark:border-slate-900`}
        />
      )}
    </div>
  );
}
