import React from 'react';

const EMOJI_GROUPS = [
  { label: 'Quick', items: ['👍', '❤️', '🔥', '🚀', '🎉', '👏', '✅', '👀'] },
  { label: 'Faces', items: ['😀', '😄', '😅', '🤔', '😎', '🥳', '🙏', '💡'] },
  { label: 'Work', items: ['📌', '🛡️', '🔐', '📄', '🎧', '💻', '⚡', '☕'] },
];

export default function EmojiPicker({ onSelect, className = '' }) {
  return (
    <div
      className={`z-40 w-64 rounded-xl border border-slate-200 bg-slate-50 p-3 shadow-lg dark:border-white/[0.08] dark:bg-slate-900 ${className}`}
    >
      <div className="space-y-2.5">
        {EMOJI_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              {group.label}
            </p>
            <div className="grid grid-cols-8 gap-1">
              {group.items.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => onSelect(emoji)}
                  className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-base transition"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
