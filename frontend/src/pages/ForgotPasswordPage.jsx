import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Mail } from 'lucide-react';
import { api } from '../utils/api';
import { useToast } from '../context/ToastContext';
import KordMark from '../components/common/KordMark';

export default function ForgotPasswordPage() {
  const { addToast } = useToast();

  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState('');
  const [devResetUrl, setDevResetUrl] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const data = await api.post('/auth/forgot-password', { email });
      setSent(data.message || 'If an account exists for that email, a reset link is on its way.');
      setDevResetUrl(data.devResetUrl || '');
    } catch (err) {
      addToast(err.message || 'Could not send the reset link', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-slate-50 p-6 dark:border-white/[0.08] dark:bg-slate-900 sm:p-8">
        <div className="mb-7 flex items-center gap-2.5">
          <KordMark size="lg" />
          <div>
            <p className="text-[15px] font-semibold tracking-[-0.01em]">Kord</p>
            <p className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-slate-500">
              Unified collaboration
            </p>
          </div>
        </div>

        <h1 className="font-display text-[2rem] leading-none tracking-[-0.02em]">Forgot password</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Enter the email on your account. We will send you a link to choose a new password.
        </p>

        {sent ? (
          <div className="mt-7 space-y-4">
            <p
              role="status"
              className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-800 dark:text-emerald-300"
            >
              {sent}
            </p>
            {devResetUrl && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Email is not set up on this server. Use this local link:{' '}
                <Link
                  to={devResetUrl.replace(/^https?:\/\/[^/]+/, '')}
                  className="font-medium text-slate-900 underline decoration-slate-300 underline-offset-4 dark:text-paper dark:decoration-white/25"
                >
                  choose a new password
                </Link>
              </p>
            )}
            <button type="button" onClick={() => setSent('')} className="kord-btn-secondary w-full">
              Send again to another email
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            <div>
              <label className="mb-1.5 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                className="kord-input"
                placeholder="you@company.com"
              />
            </div>

            <button type="submit" disabled={submitting} className="kord-btn-primary w-full">
              {submitting ? 'Sending...' : 'Send reset link'}
              <Mail className="w-4 h-4" />
            </button>
          </form>
        )}

        <Link
          to="/login"
          className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 transition hover:text-slate-900 dark:text-slate-300 dark:hover:text-paper"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to sign in
        </Link>
      </div>
    </div>
  );
}
