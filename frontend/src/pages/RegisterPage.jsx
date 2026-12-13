import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import KordMark from '../components/common/KordMark';

const FIELDS = [
  { key: 'name', label: 'Full name', type: 'text', placeholder: 'Jordan Rivera' },
  { key: 'username', label: 'Username', type: 'text', placeholder: 'jordanrivera' },
  { key: 'email', label: 'Email address', type: 'email', placeholder: 'jordan@company.com' },
  { key: 'password', label: 'Password', type: 'password', placeholder: 'At least 6 characters' },
];

export default function RegisterPage() {
  const { register } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({ name: '', username: '', email: '', password: '' });
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await register(form);
      addToast('Account created. Complete your profile setup.', 'success');
      navigate('/setup-profile');
    } catch (err) {
      addToast(err.message || 'Registration failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-slate-50 p-7 dark:border-white/[0.08] dark:bg-slate-900">
        <div className="mb-7 flex items-center gap-2.5">
          <KordMark size="md" />
          <div>
            <p className="text-[15px] font-semibold tracking-[-0.01em]">Kord</p>
            <p className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-slate-500">
              New account
            </p>
          </div>
        </div>

        <h1 className="font-display text-[2rem] leading-none tracking-[-0.02em]">
          Create your account
        </h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Join workspaces, start group chats, and collaborate in real time.
        </p>

        <form onSubmit={handleSubmit} className="mt-7 space-y-4">
          {FIELDS.map((field) => (
            <div key={field.key}>
              <label className="mb-1.5 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                {field.label}
              </label>
              <input
                type={field.type}
                required
                minLength={field.key === 'password' ? 6 : undefined}
                value={form[field.key]}
                onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}
                className="kord-input"
                placeholder={field.placeholder}
              />
            </div>
          ))}

          <button type="submit" disabled={submitting} className="kord-btn-primary w-full">
            <UserPlus className="w-4 h-4" />
            {submitting ? 'Creating account...' : 'Create account'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-500 dark:text-slate-400">
          Already have an account?{' '}
          <Link
            to="/login"
            className="font-medium text-slate-900 underline decoration-slate-300 underline-offset-4 transition hover:decoration-slate-900 dark:text-paper dark:decoration-white/25 dark:hover:decoration-white"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
