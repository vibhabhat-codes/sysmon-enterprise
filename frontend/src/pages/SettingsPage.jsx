import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Settings, Bell, Shield, RefreshCw, Save } from 'lucide-react';
import { PageHeader } from '../components/ui';
import { authAPI } from '../services/api';
import { useAuthStore } from '../store/authStore';
import toast from 'react-hot-toast';

function Section({ title, icon: Icon, children }) {
  return (
    <div className="card p-5">
      <div className="flex items-center gap-2 mb-4">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent-500/10">
          <Icon className="h-4 w-4 text-accent-400" />
        </div>
        <h2 className="font-semibold text-slate-200 text-sm">{title}</h2>
      </div>
      {children}
    </div>
  );
}

function ThresholdInput({ label, value, onChange, description }) {
  return (
    <div className="flex items-center justify-between py-2.5 border-b last:border-0" style={{ borderColor: 'var(--border-subtle)' }}>
      <div>
        <p className="text-sm text-slate-300">{label}</p>
        {description && <p className="text-xs text-slate-500 mt-0.5">{description}</p>}
      </div>
      <div className="flex items-center gap-2">
        <input
          type="number"
          min="0"
          max="100"
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-20 rounded-lg border bg-white/5 px-3 py-1.5 text-center text-sm text-white outline-none focus:border-accent-500/50"
          style={{ borderColor: 'var(--border-subtle)' }}
        />
        <span className="text-xs text-slate-500">%</span>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const { user, updateUser } = useAuthStore();
  const queryClient = useQueryClient();

  const [thresholds, setThresholds] = useState({
    cpuWarning: user?.alertThresholds?.cpuWarning ?? 80,
    cpuCritical: user?.alertThresholds?.cpuCritical ?? 90,
    ramWarning: user?.alertThresholds?.ramWarning ?? 80,
    ramCritical: user?.alertThresholds?.ramCritical ?? 95,
    diskWarning: user?.alertThresholds?.diskWarning ?? 85,
    diskCritical: user?.alertThresholds?.diskCritical ?? 90,
  });

  const [notifPrefs, setNotifPrefs] = useState({
    email: user?.notificationPrefs?.email ?? true,
    telegram: user?.notificationPrefs?.telegram ?? false,
    discord: user?.notificationPrefs?.discord ?? false,
  });

  const [profile, setProfile] = useState({ name: user?.name || '' });

  const saveMutation = useMutation({
    mutationFn: (data) => authAPI.updateProfile(data),
    onSuccess: (res) => {
      updateUser(res.data.user);
      toast.success('Settings saved successfully');
    },
    onError: () => toast.error('Failed to save settings'),
  });

  const handleSave = () => {
    saveMutation.mutate({
      name: profile.name,
      alertThresholds: thresholds,
      notificationPrefs: notifPrefs,
    });
  };

  const setThreshold = (key) => (val) => setThresholds((t) => ({ ...t, [key]: val }));

  return (
    <div className="space-y-5 max-w-2xl">
      <PageHeader
        title="Settings"
        subtitle="Configure alerts, notifications, and preferences"
        actions={
          <button
            onClick={handleSave}
            disabled={saveMutation.isPending}
            className="btn-primary text-xs py-2"
          >
            {saveMutation.isPending ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save Changes
          </button>
        }
      />

      {/* Profile */}
      <Section title="Profile" icon={Shield}>
        <div className="space-y-3">
          <div>
            <label className="mb-1.5 block text-xs text-slate-400">Display Name</label>
            <input
              value={profile.name}
              onChange={(e) => setProfile({ name: e.target.value })}
              className="w-full rounded-lg border bg-white/5 px-3 py-2 text-sm text-white outline-none focus:border-accent-500/50"
              style={{ borderColor: 'var(--border-subtle)' }}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs text-slate-400">Email</label>
            <input
              value={user?.email || ''}
              disabled
              className="w-full rounded-lg border bg-white/5 px-3 py-2 text-sm text-slate-500 outline-none cursor-not-allowed"
              style={{ borderColor: 'var(--border-subtle)' }}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs text-slate-400">Role</label>
            <span className="inline-block rounded-md bg-accent-500/15 px-2.5 py-1 text-xs font-medium text-accent-400 capitalize">
              {user?.role}
            </span>
          </div>
        </div>
      </Section>

      {/* Alert Thresholds */}
      <Section title="Alert Thresholds" icon={Settings}>
        <ThresholdInput label="CPU Warning" value={thresholds.cpuWarning} onChange={setThreshold('cpuWarning')} description="Medium severity alert" />
        <ThresholdInput label="CPU Critical" value={thresholds.cpuCritical} onChange={setThreshold('cpuCritical')} description="High/Critical alert trigger" />
        <ThresholdInput label="RAM Warning" value={thresholds.ramWarning} onChange={setThreshold('ramWarning')} />
        <ThresholdInput label="RAM Critical" value={thresholds.ramCritical} onChange={setThreshold('ramCritical')} />
        <ThresholdInput label="Disk Warning" value={thresholds.diskWarning} onChange={setThreshold('diskWarning')} />
        <ThresholdInput label="Disk Critical" value={thresholds.diskCritical} onChange={setThreshold('diskCritical')} />
      </Section>

      {/* Notification Preferences */}
      <Section title="Notifications" icon={Bell}>
        <div className="space-y-0">
          {[
            { key: 'email', label: 'Email Alerts', description: 'Receive high/critical alerts by email' },
            { key: 'telegram', label: 'Telegram Bot', description: 'Send alerts to your Telegram channel (configure TELEGRAM_BOT_TOKEN in .env)' },
            { key: 'discord', label: 'Discord Webhook', description: 'Post alerts to Discord channel (configure DISCORD_WEBHOOK_URL in .env)' },
          ].map(({ key, label, description }) => (
            <div key={key} className="flex items-center justify-between py-3 border-b last:border-0" style={{ borderColor: 'var(--border-subtle)' }}>
              <div>
                <p className="text-sm text-slate-300">{label}</p>
                <p className="text-xs text-slate-500 mt-0.5">{description}</p>
              </div>
              <button
                onClick={() => setNotifPrefs((p) => ({ ...p, [key]: !p[key] }))}
                className={`relative h-5 w-9 rounded-full transition-colors ${notifPrefs[key] ? 'bg-accent-500' : 'bg-white/10'}`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${notifPrefs[key] ? 'translate-x-4' : ''}`}
                />
              </button>
            </div>
          ))}
        </div>
      </Section>

      {/* Agent Setup Info */}
      <Section title="Agent Setup" icon={RefreshCw}>
        <div className="space-y-3">
          <p className="text-sm text-slate-400">Deploy the Python monitoring agent on each machine you want to monitor:</p>
          <div className="rounded-lg bg-black/30 p-3 font-mono text-xs text-emerald-400 space-y-1" style={{ border: '1px solid rgba(52,211,153,0.1)' }}>
            <p className="text-slate-500"># Install dependencies</p>
            <p>pip install psutil requests</p>
            <p className="mt-2 text-slate-500"># Run the agent</p>
            <p>python agent.py \</p>
            <p className="pl-4">--server http://your-backend:5000 \</p>
            <p className="pl-4">--key YOUR_AGENT_KEY \</p>
            <p className="pl-4">--name "Production Server 1" \</p>
            <p className="pl-4">--interval 5</p>
          </div>
          <p className="text-xs text-slate-500">
            The agent API key is configured in your backend's <code className="text-slate-400 bg-white/5 px-1 rounded">AGENT_API_KEY</code> environment variable.
          </p>
        </div>
      </Section>
    </div>
  );
}
