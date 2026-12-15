import React from 'react';
import { Check, ClipboardCheck, Clock, Pencil, X } from 'lucide-react';
import Avatar from '../common/Avatar';
import { formatDateTime } from '../../utils/format';
import { COMMITMENT_CHIP_STYLES, getCommitmentState } from './commitmentUi';

const CARD_STYLES = {
  open: 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70',
  done: 'border-emerald-500/25 bg-emerald-500/[0.04]',
  cancelled: 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40',
  overdue: 'border-rose-500/30 bg-rose-500/[0.04]',
};

export default function CommitmentCard({
  commitment,
  currentUserId,
  now,
  onDone,
  onEdit,
  onCancel,
}) {
  const { key: state, label: statusLabel, isOpen } = getCommitmentState(commitment, now);

  const assignee = commitment.assignee || null;
  const assigneeId = commitment.assigneeId || assignee?.id || '';
  const creatorId = commitment.createdBy || commitment.creator?.id || '';
  const isAssignee = assigneeId === currentUserId;
  const isCreator = creatorId === currentUserId;

  return (
    <div className={`mt-2 max-w-xl rounded-lg border px-3 py-2 ${CARD_STYLES[state]}`}>
      <div className="flex items-start gap-2">
        <ClipboardCheck
          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
            state === 'overdue'
              ? 'text-rose-500'
              : state === 'done'
                ? 'text-emerald-500'
                : 'text-brand-500'
          }`}
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p
              className={`break-words text-xs font-semibold ${
                state === 'cancelled'
                  ? 'text-slate-500 line-through dark:text-slate-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {commitment.title}
            </p>
            <span
              className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${COMMITMENT_CHIP_STYLES[state]}`}
            >
              {statusLabel}
            </span>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Avatar src={assignee?.avatar} name={assignee?.name || 'Unassigned'} size="xs" />
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {assignee?.name || 'Unassigned'}
              </span>
            </span>
            <span
              className={`inline-flex items-center gap-1 ${
                state === 'overdue' ? 'font-medium text-rose-600 dark:text-rose-400' : ''
              }`}
            >
              <Clock className="h-3 w-3" />
              Due {formatDateTime(commitment.dueAt)}
            </span>
          </div>

          {isOpen && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {isAssignee && (
                <button
                  type="button"
                  onClick={() => onDone(commitment)}
                  className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-400"
                  title="Mark commitment as done"
                >
                  <Check className="h-3 w-3" /> Done
                </button>
              )}
              {isCreator && (
                <button
                  type="button"
                  onClick={() => onEdit(commitment)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  title="Edit commitment"
                >
                  <Pencil className="h-3 w-3" /> Edit
                </button>
              )}
              {(isCreator || isAssignee) && (
                <button
                  type="button"
                  onClick={() => onCancel(commitment)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
                  title="Cancel commitment"
                >
                  <X className="h-3 w-3" /> Cancel
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
