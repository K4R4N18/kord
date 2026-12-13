import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, KeyRound, Lock, RefreshCw, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { api } from '../utils/api';
import { publishNewKeyPair, getLocalKeyPair } from '../utils/cryptoE2EE';

export default function SecuritySettingsPage() {
  const { user, updateProfile } = useAuth();
  const { setRightPanelContext } = useWorkspace();
  const { addToast } = useToast();

  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' });
  const [localKeys, setLocalKeys] = useState(() => (user ? getLocalKeyPair(user.id) : null));
  const [updatingPwd, setUpdatingPwd] = useState(false);

  useEffect(() => {
    setRightPanelContext(null);
    if (user) setLocalKeys(getLocalKeyPair(user.id));
  }, [user, setRightPanelContext]);

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setUpdatingPwd(true);
    try {
      await api.post('/auth/change-password', passwords);
      setPasswords({ currentPassword: '', newPassword: '' });
      addToast('Password updated and hashed with bcrypt.', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setUpdatingPwd(false);
    }
  };

  const handleGenerateKeys = async () => {
    try {
      const record = await publishNewKeyPair(user.id, updateProfile);
      setLocalKeys(record);
      addToast('Generated ECDH P-256 identity key pair locally.', 'success');
    } catch (err) {
      addToast(err.message || 'Key generation failed', 'error');
    }
  };

  return (
    <div className="h-full overflow-y-auto p-5 sm:p-8 space-y-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <Link
            to="/app/settings"
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-brand-400 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to User Settings
          </Link>
          <h1 className="font-display text-[1.9rem] leading-none tracking-[-0.02em]">
            Privacy &amp; security settings
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Session protection, password management, and client-side Web Crypto E2EE keys.
          </p>
        </div>

        {/* Active Security Controls */}
        <div className="kord-panel p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="w-5 h-5 text-emerald-800 dark:text-emerald-400" />
            <span>Active Security Architecture vs. E2EE Boundary</span>
          </div>
          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3.5 space-y-1.5">
              <p className="font-semibold text-emerald-800 dark:text-emerald-400">Operational Today</p>
              <ul className="space-y-1 text-slate-300">
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-800 dark:text-emerald-400 shrink-0" />
                  bcrypt password hashing + JWT session revocation
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-800 dark:text-emerald-400 shrink-0" />
                  Participant &amp; RBAC authorization on REST + Socket.IO
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-800 dark:text-emerald-400 shrink-0" />
                  Rate limiting, Helmet headers, CORS &amp; Multer MIME validation
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-800 dark:text-emerald-400 shrink-0" />
                  Optional DM client-side Web Crypto (ECDH P-256 + AES-256-GCM)
                </li>
              </ul>
            </div>

            <div className="rounded-xl border border-brand-500/25 bg-brand-500/5 p-3.5 space-y-1.5">
              <p className="font-semibold text-brand-600 dark:text-brand-400">Standard vs. Signal Protocol E2EE</p>
              <p className="text-slate-300 leading-relaxed">
                Standard channels, group chats, and unencrypted DMs transmit messages over TLS/HTTP to support server search and message history. When you enable the E2EE lock inside a 1:1 DM, plaintext is encrypted in your browser before leaving your device. Full Signal Protocol (X3DH + Double Ratchet) forward secrecy is planned for multi-device production sync.
              </p>
            </div>
          </div>
        </div>

        {/* Client-side Web Crypto Key Management */}
        <div className="kord-panel p-6 space-y-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-2.5">
              <KeyRound className="w-5 h-5 text-brand-600 dark:text-brand-400" />
              <div>
                <h2 className="text-sm font-semibold">Device E2EE Identity Key (ECDH P-256)</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Private key remains strictly in your browser storage and is never sent to Kord servers.
                </p>
              </div>
            </div>
            <button type="button" onClick={handleGenerateKeys} className="kord-btn-primary text-xs">
              <RefreshCw className="w-3.5 h-3.5" />
              {localKeys ? 'Rotate Identity Key' : 'Generate Key Pair'}
            </button>
          </div>

          {localKeys ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 text-xs space-y-1.5">
              <p className="text-slate-500 dark:text-slate-400">Key Fingerprint (SHA-256)</p>
              <p className="font-mono text-sm font-semibold text-emerald-800 dark:text-emerald-400">
                {localKeys.fingerprint}
              </p>
              <p className="text-[11px] text-slate-500">
                Created: {new Date(localKeys.createdAt).toLocaleString()}
              </p>
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No local E2EE key pair generated yet. Click <strong>Generate Key Pair</strong> to enable encrypted 1:1 DMs.
            </p>
          )}
        </div>

        {/* Change Password */}
        <form onSubmit={handlePasswordChange} className="kord-panel p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Lock className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            <span>Change Password</span>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Current Password</label>
              <input
                type="password"
                required
                value={passwords.currentPassword}
                onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}
                className="kord-input"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">New Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={passwords.newPassword}
                onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
                className="kord-input"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={updatingPwd} className="kord-btn-primary text-xs">
              {updatingPwd ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
