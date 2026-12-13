import React from 'react';

export function MessageSkeleton() {
  return (
    <div className="space-y-4 p-4 animate-pulse">
      {[1, 2, 3, 4].map((item) => (
        <div key={item} className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-800 shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-36 rounded-md bg-slate-200 dark:bg-slate-800" />
            <div className="h-3.5 w-3/4 rounded-md bg-slate-200 dark:bg-slate-800/80" />
          </div>
        </div>
      ))}
    </div>
  );
}
