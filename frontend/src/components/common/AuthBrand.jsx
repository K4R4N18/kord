import React from 'react';
import KordMark from './KordMark';

export default function AuthBrand() {
  return (
    <div className="mb-7 flex items-center gap-2.5">
      <KordMark size="lg" />
      <div>
        <p className="text-[15px] font-semibold tracking-[-0.01em]">Kord</p>
        <p className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-slate-500">
          Unified collaboration
        </p>
      </div>
    </div>
  );
}
