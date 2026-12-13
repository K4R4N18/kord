import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Avatar from '../components/common/Avatar';
import { readAvatarFile } from '../utils/avatar';

export default function ProfileSetupPage() {
  const { user, completeProfileSetup } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: user?.name || '',
    title: user?.title || 'Product Engineer',
    bio: user?.bio || '',
    customStatus: user?.customStatus || 'Ready to collaborate',
    avatar: user?.avatar || '',
  });
  const [saving, setSaving] = useState(false);

  const handleAvatarFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const avatar = await readAvatarFile(file);
      if (avatar) setForm((f) => ({ ...f, avatar }));
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await completeProfileSetup(form);
      addToast('Profile setup complete!', 'success');
      navigate('/app');
    } catch (err) {
      addToast(err.message || 'Failed to save profile', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="kord-panel w-full max-w-lg p-7">
        <p className="kord-label">Step 02</p>
        <h1 className="mt-3 font-display text-[2rem] leading-none tracking-[-0.02em]">
          Set up your profile
        </h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Help teammates recognize you across channels, groups, and calls.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div className="flex items-center gap-4">
            <Avatar src={form.avatar} name={form.name} size="xl" status="online" />
            <div>
              <label className="kord-btn-secondary text-xs cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Upload Picture
                <input type="file" accept="image/*" className="hidden" onChange={handleAvatarFile} />
              </label>
              <p className="mt-1 text-[11px] text-slate-500">PNG, JPG, or SVG avatar</p>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1.5">Display Name</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="kord-input"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1.5">Role / Title</label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="kord-input"
              placeholder="e.g. Senior Frontend Engineer"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1.5">Custom Status</label>
            <input
              type="text"
              value={form.customStatus}
              onChange={(e) => setForm({ ...form, customStatus: e.target.value })}
              className="kord-input"
              placeholder="What are you focusing on?"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1.5">Bio</label>
            <textarea
              rows={3}
              value={form.bio}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
              className="kord-input"
              placeholder="Share a quick intro..."
            />
          </div>

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => navigate('/app')}
              className="kord-btn-secondary"
            >
              Skip for now
            </button>
            <button type="submit" disabled={saving} className="kord-btn-primary">
              <Check className="w-4 h-4" />
              {saving ? 'Saving...' : 'Continue to Kord'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
