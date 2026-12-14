import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Save, Upload, Shield, Sun, Moon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import Avatar from '../components/common/Avatar';
import { readAvatarFile } from '../utils/avatar';

export default function UserSettingsPage() {
  const { user, updateProfile, theme, toggleTheme } = useAuth();
  const { setRightPanelContext } = useWorkspace();
  const { addToast } = useToast();

  const [form, setForm] = useState({
    name: user?.name || '',
    username: user?.username || '',
    title: user?.title || '',
    bio: user?.bio || '',
    customStatus: user?.customStatus || '',
    status: user?.status || 'online',
    notificationsEnabled: user?.notificationsEnabled ?? true,
    avatar: user?.avatar || '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setRightPanelContext(null);
  }, [setRightPanelContext]);

  const handleAvatarUpload = async (e) => {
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
      await updateProfile(form);
      addToast('Profile settings saved!', 'success');
    } catch (err) {
      addToast(err.message || 'Failed to update profile', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-5 sm:p-8 space-y-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-display text-[1.9rem] leading-none tracking-[-0.02em]">
              User settings
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Manage your profile identity, presence, and appearance preferences.
            </p>
          </div>
          <Link to="/app/settings/security" className="kord-btn-secondary text-xs">
            <Shield className="w-4 h-4 text-brand-600 dark:text-brand-400" /> Privacy &amp; Security
          </Link>
        </div>

        <form onSubmit={handleSubmit} className="kord-panel p-6 space-y-5">
          <div className="flex items-center gap-4">
            <Avatar src={form.avatar} name={form.name} size="xl" status={form.status} />
            <div>
              <label className="kord-btn-secondary text-xs cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Change Avatar
                <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
              </label>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{user?.email}</p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="kord-input"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Username</label>
              <input
                type="text"
                required
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                className="kord-input"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Title / Role</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="kord-input"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Presence Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="kord-input"
              >
                <option value="online">Online</option>
                <option value="away">Away</option>
                <option value="offline">Appear Offline</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Custom Status</label>
            <input
              type="text"
              value={form.customStatus}
              onChange={(e) => setForm({ ...form, customStatus: e.target.value })}
              className="kord-input"
              placeholder="What are you working on?"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Bio</label>
            <textarea
              rows={3}
              value={form.bio}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
              className="kord-input"
            />
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={form.notificationsEnabled}
                onChange={(e) => setForm({ ...form, notificationsEnabled: e.target.checked })}
              />
              Enable in-app real-time notifications
            </label>

            <button
              type="button"
              onClick={toggleTheme}
              className="kord-btn-secondary text-xs"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            </button>
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="kord-btn-primary">
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
