import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, Check, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { api } from '../utils/api';
import Avatar from '../components/common/Avatar';

export default function CreateGroupPage() {
  const { user } = useAuth();
  const { refreshAll, setRightPanelContext } = useWorkspace();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [users, setUsers] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setRightPanelContext(null);
    api
      .get('/users')
      .then((res) => setUsers((res.users || []).filter((u) => u.id !== user?.id)))
      .catch(() => addToast('Could not load the people list. Reload to try again.', 'error'));
  }, [user?.id, setRightPanelContext, addToast]);

  const toggleUser = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      const res = await api.post('/groups', {
        name: name.trim(),
        description: description.trim(),
        memberIds: selectedIds,
      });
      await refreshAll();
      addToast(`Created group "${res.group.name}"!`, 'success');
      navigate(`/app/groups/${res.group.id}`);
    } catch (err) {
      addToast(err.message || 'Failed to create group', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-5 sm:p-8">
      <div className="max-w-2xl mx-auto space-y-6">
        <button
          type="button"
          onClick={() => navigate('/app/groups')}
          className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-brand-400"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Group Conversations
        </button>

        <div className="kord-panel p-6 sm:p-7 space-y-6">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-slate-200 text-slate-500 dark:border-white/[0.08] dark:text-slate-300">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <p className="kord-label">New group</p>
              <h1 className="mt-1 font-display text-[1.7rem] leading-none tracking-[-0.02em]">
                Create a group conversation
              </h1>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Bring teammates together with shared media, pinned items, and group calls.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">Group Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="kord-input"
                placeholder="e.g. Q4 Product Launch"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Description
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="kord-input"
                placeholder="What is this group focused on?"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                Select Participants ({selectedIds.length} selected)
              </label>
              <div className="grid sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
                {users.map((person) => {
                  const chosen = selectedIds.includes(person.id);
                  return (
                    <button
                      key={person.id}
                      type="button"
                      onClick={() => toggleUser(person.id)}
                      className={`flex items-center justify-between gap-2 rounded-md border p-2.5 text-left transition ${
                        chosen
                          ? 'border-brand-500 bg-brand-600/15'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar src={person.avatar} name={person.name} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">{person.name}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">@{person.username}</p>
                        </div>
                      </div>
                      {chosen && <Check className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate('/app/groups')}
                className="kord-btn-secondary"
              >
                Cancel
              </button>
              <button type="submit" disabled={submitting} className="kord-btn-primary">
                {submitting ? 'Creating...' : 'Create Group'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
