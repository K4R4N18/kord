import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [confirmState, setConfirmState] = useState(null);
  const dialogRef = useRef(null);
  const confirmButtonRef = useRef(null);

  // The dialog behaves like a modal: focus moves in, Tab stays inside, Escape cancels.
  useEffect(() => {
    if (!confirmState) return undefined;
    const previouslyFocused = document.activeElement;
    confirmButtonRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        confirmState.onCancel();
        return;
      }
      if (event.key !== 'Tab') return;
      const buttons = dialogRef.current?.querySelectorAll('button');
      if (!buttons || buttons.length === 0) return;
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (previouslyFocused && previouslyFocused.focus) previouslyFocused.focus();
    };
  }, [confirmState]);

  const addToast = useCallback((message, type = 'info', duration = 4000) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    if (duration > 0) {
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, duration);
    }
  }, []);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const confirm = useCallback(
    ({ title, message, confirmLabel = 'Confirm', danger = false }) =>
      new Promise((resolve) => {
        setConfirmState({
          title,
          message,
          confirmLabel,
          danger,
          onConfirm: () => {
            setConfirmState(null);
            resolve(true);
          },
          onCancel: () => {
            setConfirmState(null);
            resolve(false);
          },
        });
      }),
    []
  );

  return (
    <ToastContext.Provider value={{ addToast, confirm }}>
      {children}

      {/* Toast stack */}
      <div
        role="status"
        aria-live={toasts.some((toast) => toast.type === 'error') ? 'assertive' : 'polite'}
        aria-atomic="false"
        className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((toast) => {
          const Icon =
            toast.type === 'success'
              ? CheckCircle2
              : toast.type === 'error'
              ? AlertCircle
              : Info;
          const border =
            toast.type === 'success'
              ? 'border-emerald-500/40'
              : toast.type === 'error'
              ? 'border-rose-500/40'
              : 'border-brand-500/40';
          const iconColor =
            toast.type === 'success'
              ? 'text-emerald-700 dark:text-emerald-400'
              : toast.type === 'error'
              ? 'text-rose-700 dark:text-rose-400'
              : 'text-brand-600 dark:text-brand-400';

          return (
            <div
              key={toast.id}
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border ${border} bg-slate-50 px-4 py-3 text-sm text-slate-900 shadow-lg dark:bg-slate-900 dark:text-slate-100`}
            >
              <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${iconColor}`} />
              <span className="flex-1 leading-snug">{toast.message}</span>
              <button
                type="button"
                onClick={() => removeToast(toast.id)}
                className="text-slate-500 transition hover:text-slate-900 dark:hover:text-slate-200"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Confirmation dialog */}
      {confirmState && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/80 p-4 ">
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="kord-confirm-title"
            aria-describedby="kord-confirm-message"
            className="w-full max-w-md rounded-xl border border-slate-200 bg-slate-50 p-6 shadow-lg dark:border-white/[0.08] dark:bg-slate-900"
          >
            <h3
              id="kord-confirm-title"
              className="font-display text-xl leading-tight tracking-[-0.01em] text-slate-900 dark:text-slate-100"
            >
              {confirmState.title}
            </h3>
            <p
              id="kord-confirm-message"
              className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300"
            >
              {confirmState.message}
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={confirmState.onCancel}
                className="kord-btn-secondary"
              >
                Cancel
              </button>
              <button
                ref={confirmButtonRef}
                type="button"
                onClick={confirmState.onConfirm}
                className={
                  confirmState.danger
                    ? 'inline-flex items-center justify-center rounded-md bg-rose-700 px-4 py-2 text-sm font-medium text-slate-100 transition hover:bg-rose-500'
                    : 'kord-btn-primary'
                }
              >
                {confirmState.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
