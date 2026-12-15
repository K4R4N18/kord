import React from 'react';
import { ClipboardCheck, X } from 'lucide-react';

const INPUT_CLASS =
  'mt-1 w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';

export default function CommitmentModal({
  modal,
  form,
  setForm,
  members,
  currentUserId,
  saving,
  onClose,
  onSubmit,
}) {
  const isEdit = modal.mode === 'edit';
  const encrypted = !isEdit && modal.message?.encrypted;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/70 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={onSubmit}
        className="w-full max-w-md rounded-xl border border-slate-200 bg-slate-50 p-4 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500/15 text-brand-600 dark:text-brand-300">
              <ClipboardCheck className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {isEdit ? 'Edit commitment' : 'Make commitment'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isEdit
                  ? 'Update the owner, deadline or title.'
                  : 'Turn this message into tracked work with one owner.'}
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

        <div className="mt-4 space-y-3">
          <div>
            <label
              htmlFor="commitment-title"
              className="text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Title
            </label>
            <input
              id="commitment-title"
              type="text"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              maxLength={140}
              required
              autoFocus
              placeholder="What needs to happen?"
              className={INPUT_CLASS}
            />
            <div className="mt-1 flex items-start justify-between gap-3">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {encrypted
                  ? 'This message is encrypted. Type a short title for the commitment card.'
                  : 'Defaults to the message text. Keep it short and clear.'}
              </p>
              <span className="shrink-0 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                {form.title.length}/140
              </span>
            </div>
          </div>

          <div>
            <label
              htmlFor="commitment-owner"
              className="text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Owner
            </label>
            <select
              id="commitment-owner"
              value={form.assigneeId}
              onChange={(e) => setForm((f) => ({ ...f, assigneeId: e.target.value }))}
              required
              className={INPUT_CLASS}
            >
              {members.length === 0 && <option value="">No members found</option>}
              {members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                  {member.id === currentUserId ? ' (You)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="commitment-due"
              className="text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Deadline
            </label>
            <input
              id="commitment-due"
              type="datetime-local"
              value={form.dueAt}
              onChange={(e) => setForm((f) => ({ ...f, dueAt: e.target.value }))}
              required
              className={INPUT_CLASS}
            />
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Uses your local time. The server stores it in UTC.
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button type="button" onClick={onClose} className="kord-btn-secondary text-xs">
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || !form.title.trim() || !form.assigneeId || !form.dueAt}
            className="kord-btn-primary text-xs disabled:opacity-50"
          >
            {saving ? 'Saving...' : isEdit ? 'Save changes' : 'Create commitment'}
          </button>
        </div>
      </form>
    </div>
  );
}
