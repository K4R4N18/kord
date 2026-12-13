import React from 'react';
import { Phone, PhoneOff, Video } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSocket } from '../../context/SocketContext';
import Avatar from '../common/Avatar';

export default function IncomingCallModal() {
  const { incomingCall, acceptIncomingCall, rejectIncomingCall } = useSocket();
  const navigate = useNavigate();

  if (!incomingCall) return null;

  const handleAccept = async () => {
    const callId = incomingCall.callId;
    await acceptIncomingCall();
    navigate(`/app/call/${callId}`);
  };

  return (
    <div className="fixed inset-0 z-[115] flex items-center justify-center bg-slate-950/80  p-4">
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-slate-50 p-6 text-center shadow-lg dark:border-white/[0.08] dark:bg-slate-900">
        <div className="mx-auto flex h-20 w-20 animate-pulse items-center justify-center rounded-full ring-4 ring-brand-500/25">
          <Avatar
            src={incomingCall.caller?.avatar}
            name={incomingCall.caller?.name}
            size="xl"
          />
        </div>
        <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.18em] text-brand-500 dark:text-brand-400">
          Incoming {incomingCall.type === 'video' ? 'video' : 'audio'} call
        </p>
        <h3 className="mt-1.5 font-display text-2xl leading-tight tracking-[-0.02em] text-slate-900 dark:text-slate-100">
          {incomingCall.caller?.name}
        </h3>
        <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
          @{incomingCall.caller?.username}
        </p>

        <div className="mt-7 flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={rejectIncomingCall}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-700 hover:bg-rose-600 text-slate-100 shadow-lg transition"
            title="Decline call"
          >
            <PhoneOff className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={handleAccept}
            className="flex h-12 px-6 items-center gap-2 rounded-full bg-emerald-700 hover:bg-emerald-600 text-slate-100 font-medium shadow-lg transition"
          >
            {incomingCall.type === 'video' ? (
              <Video className="w-5 h-5" />
            ) : (
              <Phone className="w-5 h-5" />
            )}
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}
