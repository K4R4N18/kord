import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import KordMark from '../components/common/KordMark';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { api } from '../utils/api';

export default function CreateTeamPage() {
  const { refreshAll, setActiveTeamId, setRightPanelContext } = useWorkspace();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setRightPanelContext(null);
  }, [setRightPanelContext]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      const res = await api.post('/teams', {
        name: name.trim(),
        description: description.trim(),
      });
      await refreshAll();
      setActiveTeamId(res.team.id);
      addToast(`Workspace "${res.team.name}" created with default channels!`, 'success');
      navigate(`/app/teams/${res.team.id}`);
    } catch (err) {
      addToast(err.message || 'Failed to create workspace', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-5 sm:p-8">
      <div className="max-w-xl mx-auto space-y-6">
        <button
          type="button"
          onClick={() => navigate('/app')}
          className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-brand-400"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Dashboard
        </button>

        <div className="kord-panel p-6 sm:p-7 space-y-6">
          <div className="flex items-center gap-3">
            <KordMark size="lg" />
            <div>
              <p className="kord-label">New workspace</p>
              <h1 className="mt-1 font-display text-[1.7rem] leading-none tracking-[-0.02em]">
                Create a team workspace
              </h1>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Each workspace gets isolated text &amp; voice channels, roles, and invitation links.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Workspace Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="kord-input"
                placeholder="e.g. Horizon AI Platform"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Description
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="kord-input"
                placeholder="Describe your team's mission or department..."
              />
            </div>

            <div className="rounded-xl bg-slate-100 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3.5 text-xs text-slate-500 dark:text-slate-400">
              Automatically creates <code className="font-mono text-brand-500 dark:text-brand-400">#general</code>,{' '}
              <code className="font-mono text-brand-500 dark:text-brand-400">#announcements</code>,{' '}
              <code className="font-mono text-brand-500 dark:text-brand-400">#development</code>,{' '}
              <code className="font-mono text-brand-500 dark:text-brand-400">#random</code>, and{' '}
              <code className="text-emerald-700 dark:text-emerald-400">#voice-lounge</code>.
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate('/app')}
                className="kord-btn-secondary"
              >
                Cancel
              </button>
              <button type="submit" disabled={submitting} className="kord-btn-primary">
                {submitting ? 'Creating...' : 'Create Workspace'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
