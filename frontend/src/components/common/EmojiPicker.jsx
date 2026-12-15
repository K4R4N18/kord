import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const EMOJI_GROUPS = [
  { label: 'Quick', items: ['👍', '❤️', '🔥', '🚀', '🎉', '👏', '✅', '👀'] },
  { label: 'Faces', items: ['😀', '😄', '😅', '🤔', '😎', '🥳', '🙏', '💡'] },
  { label: 'Work', items: ['📌', '🛡️', '🔐', '📄', '🎧', '💻', '⚡', '☕'] },
];

const GAP = 8;
const VIEWPORT_MARGIN = 8;

export default function EmojiPicker({ onSelect, onClose, anchorEl, className = '' }) {
  const panelRef = useRef(null);
  const [pos, setPos] = useState(null);

  useLayoutEffect(() => {
    const update = () => {
      const panel = panelRef.current;
      if (!panel || !anchorEl) return;
      const rect = anchorEl.getBoundingClientRect();
      const width = panel.offsetWidth;
      const height = panel.offsetHeight;

      // Prefer opening above the anchor, then below it, then clamp to the viewport.
      let top = rect.top - height - GAP;
      if (top < VIEWPORT_MARGIN) top = rect.bottom + GAP;
      top = Math.max(VIEWPORT_MARGIN, Math.min(top, window.innerHeight - height - VIEWPORT_MARGIN));

      // Align the right edge of the panel with the right edge of the anchor.
      let left = rect.right - width;
      left = Math.max(VIEWPORT_MARGIN, Math.min(left, window.innerWidth - width - VIEWPORT_MARGIN));

      setPos({ top, left });
    };

    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [anchorEl]);

  useEffect(() => {
    const onPointerDown = (e) => {
      if (panelRef.current?.contains(e.target)) return;
      if (anchorEl?.contains(e.target)) return;
      onClose?.();
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [anchorEl, onClose]);

  return createPortal(
    <div
      ref={panelRef}
      style={{ position: 'fixed', top: pos?.top ?? 0, left: pos?.left ?? 0, visibility: pos ? 'visible' : 'hidden' }}
      className={`z-50 w-64 rounded-xl border border-slate-200 bg-slate-50 p-3 shadow-xl dark:border-white/[0.08] dark:bg-slate-900 ${className}`}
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
    </div>,
    document.body
  );
}
