import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, KeyRound } from 'lucide-react';
import { api } from '../utils/api';
import { useToast } from '../context/ToastContext';
import KordMark from '../components/common/KordMark';

export default function ResetPasswordPage() {
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      addToast('The two passwords do not match.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/auth/reset-password', { token, newPassword });
      addToast('Password updated. Sign in with your new password.', 'success');
      navigate('/login', { replace: true });
    } catch (err) {
      addToast(err.message || 'Could not update the password', 'error');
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

        <h1 className="font-display text-[2rem] leading-none tracking-[-0.02em]">Choose a new password</h1>

        {token ? (
          <>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Use 6 or more characters. Old sessions will sign out.
            </p>

            <form onSubmit={handleSubmit} className="mt-7 space-y-4">
              <div>
                <label className="mb-1.5 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  New password
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  className="kord-input"
                  placeholder="••••••••"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Confirm new password
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  className="kord-input"
                  placeholder="••••••••"
                />
              </div>

              <button type="submit" disabled={submitting} className="kord-btn-primary w-full">
                {submitting ? 'Saving...' : 'Update password'}
                <KeyRound className="w-4 h-4" />
              </button>
            </form>
          </>
        ) : (
          <div className="mt-7 space-y-4">
            <p
              role="status"
              className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-800 dark:text-amber-300"
            >
              This link has no reset code. Open the link from the email again, or ask for a new one.
            </p>
            <Link to="/forgot-password" className="kord-btn-primary w-full">
              Request a new link
            </Link>
          </div>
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
