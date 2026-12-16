import React, { useState } from 'react';
import {
  Bell,
  Check,
  Cloud,
  Copy,
  Mail,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Save,
  Send,
  Settings,
  Smartphone,
} from 'lucide-react';
import type { MonitorConfig, RemoteSyncSettings } from '../types';
import { subscribeToWebPush } from '../utils/notifications';
import { registerPushSubscription } from '../services/dataClient';

interface AdminSettingsProps {
  config: MonitorConfig;
  syncSettings: RemoteSyncSettings;
  backendSource: string;
  onSaveConfig: (next: MonitorConfig) => Promise<void>;
  onSaveSyncSettings: (next: RemoteSyncSettings) => void;
  onManualCheck: (mockScenario?: string) => Promise<void>;
  checking: boolean;
}

export const AdminSettings: React.FC<AdminSettingsProps> = ({
  config,
  syncSettings,
  backendSource,
  onSaveConfig,
  onSaveSyncSettings,
  onManualCheck,
  checking,
}) => {
  const [draft, setDraft] = useState<MonitorConfig>(config);
  const [syncDraft, setSyncDraft] = useState<RemoteSyncSettings>(syncSettings);
  const [saving, setSaving] = useState(false);
  const [pushStatus, setPushStatus] = useState<string>('');
  const [subscriptionJson, setSubscriptionJson] = useState<string>('');
  const [copiedSub, setCopiedSub] = useState(false);

  const updateEvent = (key: keyof MonitorConfig['notifications']['events'], val: boolean) => {
    setDraft((prev) => ({
      ...prev,
      notifications: {
        ...prev.notifications,
        events: {
          ...prev.notifications.events,
          [key]: val,
        },
      },
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      onSaveSyncSettings(syncDraft);
      await onSaveConfig(draft);
    } finally {
      setSaving(false);
    }
  };

  const handleEnableBrowserPush = async () => {
    const vapidKey = syncDraft.vapidPublicKey || draft.vapid_public_key || '';
    const { subscription, error } = await subscribeToWebPush(vapidKey);
    if (error && !subscription) {
      setPushStatus(error);
      return;
    }
    if (subscription) {
      setSubscriptionJson(JSON.stringify(subscription.toJSON()));
      const res = await registerPushSubscription(subscription, backendSource, syncDraft);
      setPushStatus(res.message);
    }
  };

  const handleCopySubscription = async () => {
    if (!subscriptionJson) return;
    await navigator.clipboard.writeText(subscriptionJson);
    setCopiedSub(true);
    setTimeout(() => setCopiedSub(false), 2000);
  };

  return (
    <div className="space-y-5">
      {/* Monitoring Control Card */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Settings className="h-5 w-5 text-indigo-500" />
              Admin Monitoring Controls
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Respects official portal rate limits (minimum 10-minute interval, max 4 public page reads per cycle).
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() =>
                setDraft((prev) => ({
                  ...prev,
                  monitoring_enabled: !prev.monitoring_enabled,
                }))
              }
              className={`inline-flex min-h-[48px] items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                draft.monitoring_enabled
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/40'
              }`}
            >
              {draft.monitoring_enabled ? (
                <>
                  <PlayCircle className="h-5 w-5" /> Monitoring Active
                </>
              ) : (
                <>
                  <PauseCircle className="h-5 w-5" /> Monitoring Paused
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onManualCheck()}
              disabled={checking}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
              Run Manual Check
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Monitoring Frequency
            </label>
            <select
              value={draft.check_interval_minutes}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  check_interval_minutes: Number(e.target.value),
                }))
              }
              className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
            >
              <option value={10}>Every 10 minutes (Recommended)</option>
              <option value={15}>Every 15 minutes</option>
              <option value={30}>Every 30 minutes</option>
              <option value={60}>Every 60 minutes</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Slow Response Threshold (ms)
            </label>
            <input
              type="number"
              min={1500}
              max={15000}
              step={500}
              value={draft.slow_threshold_ms}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, slow_threshold_ms: Number(e.target.value) }))
              }
              className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              History Retention Window
            </label>
            <select
              value={draft.history_retention_days}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  history_retention_days: Number(e.target.value),
                }))
              }
              className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
            >
              <option value={7}>7 days</option>
              <option value={14}>14 days</option>
              <option value={30}>30 days (Default)</option>
              <option value={90}>90 days</option>
            </select>
          </div>
        </div>
      </section>

      {/* Notification Channels & Triggers */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 space-y-5">
        <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Bell className="h-5 w-5 text-indigo-500" />
          Notification Channels & Mobile Push Setup
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Browser / Android PWA Push */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-white">
                <Smartphone className="h-4 w-4 text-indigo-500" /> Android / Web Push
              </span>
              <input
                type="checkbox"
                checked={draft.notifications.browser_push_enabled}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    notifications: { ...prev.notifications, browser_push_enabled: e.target.checked },
                  }))
                }
                className="h-5 w-5 rounded text-indigo-600"
              />
            </div>
            <input
              type="text"
              value={syncDraft.vapidPublicKey}
              onChange={(e) => setSyncDraft((p) => ({ ...p, vapidPublicKey: e.target.value }))}
              placeholder="VAPID Public Key (for background push)"
              className="w-full min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-mono text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={handleEnableBrowserPush}
              className="w-full min-h-[44px] rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition"
            >
              Enable Push on This Device
            </button>
            {pushStatus && (
              <p className="text-xs text-slate-600 dark:text-slate-300">{pushStatus}</p>
            )}
            {subscriptionJson && (
              <button
                type="button"
                onClick={handleCopySubscription}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 py-2 text-xs font-semibold"
              >
                {copiedSub ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedSub ? 'Copied Subscription JSON' : 'Copy Push Subscription JSON'}
              </button>
            )}
          </div>

          {/* Email Alerts */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-white">
                <Mail className="h-4 w-4 text-indigo-500" /> Email Alerts
              </span>
              <input
                type="checkbox"
                checked={draft.notifications.email_enabled}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    notifications: { ...prev.notifications, email_enabled: e.target.checked },
                  }))
                }
                className="h-5 w-5 rounded text-indigo-600"
              />
            </div>
            <input
              type="email"
              value={draft.notifications.email_address}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  notifications: { ...prev.notifications, email_address: e.target.value },
                }))
              }
              placeholder="you@gmail.com"
              className="w-full min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
            />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Uses free Gmail SMTP App Password stored safely in GitHub Secrets (`SMTP_USER`, `SMTP_PASSWORD`).
            </p>
          </div>

          {/* Telegram Bot */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-white">
                <Send className="h-4 w-4 text-indigo-500" /> Telegram Mobile Alerts
              </span>
              <input
                type="checkbox"
                checked={draft.notifications.telegram_enabled}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    notifications: { ...prev.notifications, telegram_enabled: e.target.checked },
                  }))
                }
                className="h-5 w-5 rounded text-indigo-600"
              />
            </div>
            <input
              type="text"
              value={draft.notifications.telegram_chat_id}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  notifications: { ...prev.notifications, telegram_chat_id: e.target.value },
                }))
              }
              placeholder="Telegram Chat ID (e.g. 123456789)"
              className="w-full min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
            />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              100% free via @BotFather. Put `TELEGRAM_BOT_TOKEN` in GitHub Secrets (never stored in browser).
            </p>
          </div>
        </div>

        {/* Event Triggers */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
          {(
            [
              ['website_accessible', '1. Website becomes accessible'],
              ['registration_opened', '2. Application registration opens'],
              ['application_form_accessible', '3. Form accessible (PRIORITY)'],
              ['website_crashed', '4. Website crashes again'],
              ['status_page_available', '5. Status page becomes available'],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-3 text-xs sm:text-sm cursor-pointer"
            >
              <span className="font-medium text-slate-800 dark:text-slate-200">{label}</span>
              <input
                type="checkbox"
                checked={draft.notifications.events[key]}
                onChange={(e) => updateEvent(key, e.target.checked)}
                className="h-5 w-5 rounded text-indigo-600"
              />
            </label>
          ))}
        </div>
      </section>

      {/* Cloud Sync & GitHub / Supabase Connection */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Cloud className="h-5 w-5 text-indigo-500" />
              Cloud Sync & Remote Trigger ({backendSource})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Connect GitHub Raw live logs + optional Supabase Free Tier for instant mobile sync.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Data Source Mode</label>
            <select
              value={syncDraft.mode}
              onChange={(e) =>
                setSyncDraft((p) => ({ ...p, mode: e.target.value as RemoteSyncSettings['mode'] }))
              }
              className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
            >
              <option value="auto">Auto (Local API → Supabase → GitHub Raw)</option>
              <option value="github">GitHub Raw JSON</option>
              <option value="supabase">Supabase Free Tier</option>
              <option value="local">Local Python Server</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">GitHub Owner</label>
            <input
              type="text"
              value={syncDraft.githubOwner}
              onChange={(e) => setSyncDraft((p) => ({ ...p, githubOwner: e.target.value }))}
              placeholder="your-github-username"
              className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">GitHub Repo</label>
            <input
              type="text"
              value={syncDraft.githubRepo}
              onChange={(e) => setSyncDraft((p) => ({ ...p, githubRepo: e.target.value }))}
              placeholder="cm-kamal-portal-monitor"
              className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">
              GitHub PAT (Optional, for remote Run Check)
            </label>
            <input
              type="password"
              value={syncDraft.githubPat}
              onChange={(e) => setSyncDraft((p) => ({ ...p, githubPat: e.target.value }))}
              placeholder="Fine-grained PAT (Actions: write)"
              className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">
              Supabase Project URL (Optional)
            </label>
            <input
              type="url"
              value={syncDraft.supabaseUrl}
              onChange={(e) => setSyncDraft((p) => ({ ...p, supabaseUrl: e.target.value }))}
              placeholder="https://xyz.supabase.co"
              className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">
              Supabase Anon Key (Optional)
            </label>
            <input
              type="password"
              value={syncDraft.supabaseAnonKey}
              onChange={(e) => setSyncDraft((p) => ({ ...p, supabaseAnonKey: e.target.value }))}
              placeholder="eyJhbGci..."
              className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
            />
          </div>
        </div>

        {/* Local Test Simulator when connected to local API */}
        {backendSource === 'local-api' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5 space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Local Verification Simulator (Test Status Transitions & Alerts)
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                ['green', 'Simulate GREEN (Form Live)'],
                ['yellow', 'Simulate YELLOW (Homepage Only)'],
                ['orange', 'Simulate ORANGE (Slow / 503)'],
                ['red_403', 'Simulate RED (403 CloudFront)'],
                ['red_timeout', 'Simulate RED (Timeout)'],
              ].map(([sc, lbl]) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => onManualCheck(sc)}
                  disabled={checking}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold hover:border-indigo-500 transition"
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-6 py-3 text-sm font-bold text-white shadow-md shadow-indigo-600/20 transition disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </section>
    </div>
  );
};
