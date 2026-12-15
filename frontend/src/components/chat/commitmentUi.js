export const COMMITMENT_CHIP_STYLES = {
  open: 'bg-brand-500/10 text-brand-700 dark:text-brand-300 border-brand-500/30',
  done: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
  cancelled:
    'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-300 dark:border-slate-700',
  overdue: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30',
};

// Shared display state for cards and the panel, based on the deadline and clock.
export function getCommitmentState(commitment, now) {
  const isOpen = commitment.status === 'open';
  const overdue = isOpen && new Date(commitment.dueAt).getTime() <= now;
  const key = overdue ? 'overdue' : commitment.status;
  const label =
    key === 'overdue'
      ? 'Overdue'
      : key === 'done'
        ? 'Done'
        : key === 'cancelled'
          ? 'Cancelled'
          : 'Open';
  return { key, label, isOpen, overdue };
}
