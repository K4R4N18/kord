import React, { useState } from 'react';
import { ClipboardCheck, Clock, X } from 'lucide-react';
import Avatar from '../common/Avatar';
import { formatDateTime } from '../../utils/format';
import { COMMITMENT_CHIP_STYLES, getCommitmentState } from './commitmentUi';

export default function CommitmentsPanel({ commitments, now, onClose, onJump }) {
  const [tab, setTab] = useState('open');

  const openList = commitments
    .filter((c) => c.status === 'open')
    .sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt));
  const closedList = commitments
    .filter((c) => c.status !== 'open')
    .sort((a, b) => new Date(b.completedAt || b.updatedAt) - new Date(a.completedAt || a.updatedAt));
  const list = tab === 'open' ? openList : closedList;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/70 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[80vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-50 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500/15 text-brand-600 dark:text-brand-300">
              <ClipboardCheck className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Commitments
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Pick an item to jump to its source message.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            title="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 border-b border-slate-200 p-2 text-xs dark:border-slate-800">
          {[
            { id: 'open', label: `Open (${openList.length})` },
            { id: 'closed', label: `Closed (${closedList.length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-md px-2 py-1.5 font-medium transition ${
                tab === item.id
                  ? 'bg-brand-600/15 text-brand-600 dark:text-brand-300'
                  : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800/70'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto p-3">
          {list.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              <ClipboardCheck className="mx-auto mb-2 h-8 w-8 opacity-40" />
              {tab === 'open'
                ? 'No open commitments in this chat yet. Use Make commitment on any message.'
                : 'No closed commitments yet.'}
            </div>
          ) : (
            list.map((commitment) => {
              const status = getCommitmentState(commitment, now);
              const assignee = commitment.assignee;
              return (
                <button
                  key={commitment.id}
                  type="button"
                  onClick={() => onJump(commitment.messageId)}
                  className="w-full rounded-lg border border-slate-200 bg-white/70 p-3 text-left transition hover:border-brand-500/40 hover:bg-white dark:border-slate-700 dark:bg-slate-950/40 dark:hover:border-brand-500/40 dark:hover:bg-slate-950/70"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p
                      className={`break-words text-xs font-semibold ${
                        commitment.status === 'cancelled'
                          ? 'text-slate-500 line-through dark:text-slate-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {commitment.title}
                    </p>
                    <span
                      className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${COMMITMENT_CHIP_STYLES[status.key]}`}
                    >
                      {status.label}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <Avatar
                        src={assignee?.avatar}
                        name={assignee?.name || 'Unassigned'}
                        size="xs"
                      />
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {assignee?.name || 'Unassigned'}
                      </span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 ${
                        status.key === 'overdue'
                          ? 'font-medium text-rose-600 dark:text-rose-400'
                          : ''
                      }`}
                    >
                      <Clock className="h-3 w-3" />
                      Due {formatDateTime(commitment.dueAt)}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
