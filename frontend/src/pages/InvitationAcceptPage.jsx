import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, X, ShieldCheck, AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { api } from '../utils/api';
import Avatar from '../components/common/Avatar';
import KordMark from '../components/common/KordMark';

export default function InvitationAcceptPage() {
  const { token } = useParams();
  const { user } = useAuth();
  const { refreshAll } = useWorkspace();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [invitation, setInvitation] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);

  useEffect(() => {
    api
      .get(`/invitations/token/${token}`)
      .then((res) => setInvitation(res.invitation))
      .catch((err) => setError(err.message || 'Invalid invitation link'))
      .finally(() => setLoading(false));
  }, [token]);

  const handleAccept = async () => {
    if (!user) {
      navigate('/login', { state: { from: `/invite/${token}` } });
      return;
    }
    setActing(true);
    try {
      const res = await api.post(`/invitations/token/${token}/accept`);
      await refreshAll();
      addToast(`Joined ${res.teamName}!`, 'success');
      navigate(`/app/teams/${res.teamId}`);
    } catch (err) {
      addToast(err.message || 'Could not accept invitation', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleReject = async () => {
    setActing(true);
    try {
      await api.post(`/invitations/token/${token}/reject`);
      addToast('Invitation declined.', 'info');
      navigate('/app');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setActing(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="kord-panel w-full max-w-md space-y-5 p-7 text-center">
        <KordMark size="lg" className="mx-auto" />

        {loading ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">Validating invitation token...</p>
        ) : error ? (
          <div className="space-y-3">
            <AlertTriangle className="w-10 h-10 text-amber-700 dark:text-amber-400 mx-auto" />
            <h1 className="font-display text-2xl leading-tight tracking-[-0.02em]">Invitation unavailable</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">{error}</p>
            <Link to="/app" className="kord-btn-primary inline-flex">
              Go to Dashboard
            </Link>
          </div>
        ) : (
          <>
            <div className="flex flex-col items-center">
              <Avatar src={invitation.team?.avatar} name={invitation.team?.name} size="xl" />
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                {invitation.inviter?.name} invited you to join
              </p>
              <h1 className="mt-1 font-display text-[1.9rem] leading-tight tracking-[-0.02em]">
                {invitation.team?.name}
              </h1>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                {invitation.team?.description}
              </p>
            </div>

            <div className="kord-inset space-y-1.5 p-3.5 text-left text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Assigned Role</span>
                <span className="font-semibold text-brand-500 dark:text-brand-400">{invitation.role}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Workspace Members</span>
                <span>{invitation.team?.memberCount || 0}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Expires</span>
                <span>{new Date(invitation.expiresAt).toLocaleDateString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Status</span>
                <span className={invitation.isValid ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}>
                  {invitation.isValid ? 'Valid & Ready' : 'Expired / Revoked'}
                </span>
              </div>
            </div>

            {invitation.isValid ? (
              <div className="flex items-center gap-3">
                {user && (
                  <button
                    type="button"
                    disabled={acting}
                    onClick={handleReject}
                    className="kord-btn-secondary flex-1"
                  >
                    <X className="w-4 h-4" /> Decline
                  </button>
                )}
                <button
                  type="button"
                  disabled={acting}
                  onClick={handleAccept}
                  className="kord-btn-primary flex-1"
                >
                  <Check className="w-4 h-4" />
                  {user ? 'Accept & Join' : 'Sign in to Join'}
                </button>
              </div>
            ) : (
              <Link to="/app" className="kord-btn-secondary w-full">
                Return to Kord
              </Link>
            )}

            <p className="text-[11px] text-slate-500 flex items-center justify-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              Token verified by Kord Invitation Guard
            </p>
          </>
        )}
      </div>
    </div>
  );
}
