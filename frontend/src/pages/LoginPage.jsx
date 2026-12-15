import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { ArrowRight, ShieldCheck, MessageSquare, Users, Video, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import KordMark from '../components/common/KordMark';

const FEATURES = [
  {
    icon: MessageSquare,
    title: 'Private & group messaging',
    body: 'Read receipts, typing indicators, replies, pins, search and optional Web Crypto encryption.',
  },
  {
    icon: Users,
    title: 'Team workspaces & invites',
    body: 'RBAC roles, text and voice channels, and invitation links with expiry and usage limits.',
  },
  {
    icon: Video,
    title: 'WebRTC calling',
    body: 'Peer-to-peer audio and video, screen sharing, and call history kept with the conversation.',
  },
];

export default function LoginPage() {
  const { login } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const redirectTo = location.state?.from || '/app';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const data = await login(identifier, password);
      addToast(`Welcome back, ${data.user.name}!`, 'success');
      navigate(data.requiresProfileSetup ? '/setup-profile' : redirectTo);
    } catch (err) {
      addToast(err.message || 'Sign in failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="grid w-full max-w-4xl gap-6 rounded-xl border border-slate-200 bg-slate-50 p-6 dark:border-white/[0.08] dark:bg-slate-900 sm:p-8 lg:grid-cols-2">
        {/* Form */}
        <div className="flex flex-col justify-center">
          <div className="mb-7 flex items-center gap-2.5">
            <KordMark size="lg" />
            <div>
              <p className="text-[15px] font-semibold tracking-[-0.01em]">Kord</p>
              <p className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-slate-500">
                Unified collaboration
              </p>
            </div>
          </div>

          <h1 className="font-display text-[2rem] leading-none tracking-[-0.02em]">Welcome back</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Sign in to reach direct messages, groups and team workspaces.
          </p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            <div>
              <label className="mb-1.5 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Email or username
              </label>
              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
                className="kord-input"
                placeholder="you@company.com"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-[11px] font-medium text-brand-500 transition hover:text-brand-400"
                >
                  Forgot password?
                </Link>
              </div>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="kord-input"
                placeholder="••••••••"
              />
            </div>

            <button type="submit" disabled={submitting} className="kord-btn-primary w-full">
              {submitting ? 'Signing in...' : 'Sign in'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="mt-5 text-xs text-slate-500 dark:text-slate-400">
            New to Kord?{' '}
            <Link
              to="/register"
              className="font-medium text-slate-900 underline decoration-slate-300 underline-offset-4 transition hover:decoration-slate-900 dark:text-paper dark:decoration-white/25 dark:hover:decoration-white"
            >
              Create an account
            </Link>
          </p>
        </div>

        {/* Platform overview */}
        <div className="flex flex-col justify-between gap-6 rounded-xl border border-slate-200 bg-slate-50 p-6 dark:border-white/[0.08] dark:bg-white/[0.02]">
          <div>
            <div className="flex items-center justify-between">
              <span className="kord-label">Workspace platform</span>
              <span className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="h-3 w-3" /> MongoDB
              </span>
            </div>

            <h2 className="mt-4 font-display text-[1.6rem] leading-[1.1] tracking-[-0.015em]">
              Everything your team needs, in one real-time hub.
            </h2>

            <div className="mt-4 divide-y divide-slate-200 border-y border-slate-200 dark:divide-white/[0.08] dark:border-white/[0.08]">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <div key={feature.title} className="flex items-start gap-3 py-3">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-slate-200 text-slate-500 dark:border-white/[0.08] dark:text-slate-400">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <div>
                      <p className="text-[12.5px] font-medium">{feature.title}</p>
                      <p className="mt-0.5 text-[11.5px] leading-relaxed text-slate-500 dark:text-slate-400">
                        {feature.body}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 pt-4 dark:border-white/[0.08]">
            <span className="inline-flex items-center gap-1.5 font-mono text-[9.5px] text-slate-500">
              <Lock className="h-3 w-3" /> bcrypt + JWT sessions
            </span>
            <Link
              to="/register"
              className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-600 transition hover:text-slate-900 dark:text-slate-300 dark:hover:text-paper"
            >
              Get started
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
