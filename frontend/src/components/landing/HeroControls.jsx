import React from 'react';

export const HERO_SHAPES = [
  { id: 0, index: '01', name: 'Orbit', caption: 'constellation shell' },
  { id: 1, index: '02', name: 'Flow', caption: 'torus knot' },
  { id: 2, index: '03', name: 'Field', caption: 'wave surface' },
];

export function HeroControls({ shape, onChange }) {
  const active = HERO_SHAPES[shape] ?? HERO_SHAPES[0];

  return (
    <div className="mt-4 overflow-hidden rounded-lg border border-white/[0.08] bg-white/[0.02]">
      <div className="flex items-center justify-between border-b border-white/[0.07] px-3 py-2.5">
        <span className="inline-flex items-center gap-2 font-mono text-[9.5px] uppercase tracking-[0.16em] text-paper-400">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 motion-safe:animate-pulse" />
          Interactive scene
        </span>
        <span className="font-mono text-[9px] text-paper-500">three.js · {active.index}/03</span>
      </div>

      <div className="grid grid-cols-3 gap-1 p-2" role="group" aria-label="Scene shape">
        {HERO_SHAPES.map((item) => {
          const selected = shape === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(item.id)}
              aria-pressed={selected}
              className={`rounded-md border px-2 py-2 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                selected
                  ? 'border-brand-500/50 bg-brand-500/15 text-paper'
                  : 'border-white/[0.07] bg-white/[0.015] text-paper-400 hover:border-white/20 hover:text-paper-200'
              }`}
            >
              <span
                className={`block font-mono text-[8.5px] tracking-[0.14em] ${
                  selected ? 'text-brand-300' : 'text-paper-500'
                }`}
              >
                {item.index}
              </span>
              <span className="mt-0.5 block text-[11.5px] font-medium">{item.name}</span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-white/[0.07] px-3 py-2">
        <span className="font-mono text-[9px] text-paper-500">{active.caption}</span>
        <span className="font-mono text-[9px] text-paper-500">move · drag · click</span>
      </div>
    </div>
  );
}
