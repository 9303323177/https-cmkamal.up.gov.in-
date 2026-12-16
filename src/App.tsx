import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  ClipboardList,
  Download,
  LayoutDashboard,
  Moon,
  Settings,
  Shield,
  Sun,
} from 'lucide-react';
import { AdminSettings } from './components/AdminSettings';
import { ApplicationAssistant } from './components/ApplicationAssistant';
import { ChartsPanel } from './components/ChartsPanel';
import { ErrorLogsPanel } from './components/ErrorLogsPanel';
import { MetricsGrid } from './components/MetricsGrid';
import { NotificationHistory } from './components/NotificationHistory';
import { PageMonitorGrid } from './components/PageMonitorGrid';
import { StatusHero } from './components/StatusHero';
import {
  fetchAllMonitoringData,
  loadRemoteSyncSettings,
  saveMonitorConfig,
  saveRemoteSyncSettings,
  triggerManualCheck,
} from './services/dataClient';
import type {
  LatestBundle,
  MonitorConfig,
  MonitoringCheckRecord,
  NotificationRecord,
  RemoteSyncSettings,
} from './types';
import { showLocalSystemNotification } from './utils/notifications';

type TabId = 'dashboard' | 'assistant' | 'notifications' | 'settings';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DEFAULT_CFG: MonitorConfig = {
  portal_url: 'https://cmkamal.up.gov.in/',
  monitoring_enabled: true,
  check_interval_minutes: 10,
  slow_threshold_ms: 4000,
  request_timeout_seconds: 15,
  history_retention_days: 30,
  notifications: {
    browser_push_enabled: true,
    email_enabled: false,
    telegram_enabled: false,
    email_address: '',
    telegram_chat_id: '',
    events: {
      website_accessible: true,
      registration_opened: true,
      application_form_accessible: true,
      website_crashed: true,
      status_page_available: true,
    },
  },
};

export function App(): React.ReactElement {
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('cmkamal_theme');
    return saved ? saved === 'dark' : true;
  });

  const [syncSettings, setSyncSettings] = useState<RemoteSyncSettings>(loadRemoteSyncSettings);
  const [latest, setLatest] = useState<LatestBundle | null>(null);
  const [history, setHistory] = useState<MonitoringCheckRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [config, setConfig] = useState<MonitorConfig>(DEFAULT_CFG);
  const [backendSource, setBackendSource] = useState<string>('static-bundle');

  const [checking, setChecking] = useState(false);
  const [testingNotification, setTestingNotification] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: 'info' | 'success' | 'error' } | null>(
    null
  );
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const prevCheckIdRef = useRef<string | null>(null);
  const prevFormOpenRef = useRef<boolean>(false);

  const showToast = useCallback((text: string, tone: 'info' | 'success' | 'error' = 'info') => {
    setToast({ text, tone });
    setTimeout(() => setToast(null), 5000);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('cmkamal_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('cmkamal_theme', 'light');
    }
  }, [darkMode]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const refreshData = useCallback(async () => {
    const data = await fetchAllMonitoringData(syncSettings);
    setLatest(data.latest);
    setHistory(data.history);
    setNotifications(data.notifications);
    if (data.config) setConfig(data.config);
    setBackendSource(data.backendSource);

    const newCheck = data.latest?.latest_check;
    if (newCheck && newCheck.id !== prevCheckIdRef.current) {
      if (prevCheckIdRef.current !== null && newCheck.application_form_accessible && !prevFormOpenRef.current) {
        void showLocalSystemNotification(
          'PRIORITY: CM KAMAL Application Form Open!',
          newCheck.status_explanation,
          'https://cmkamal.up.gov.in/',
          'priority'
        );
      }
      prevCheckIdRef.current = newCheck.id;
      prevFormOpenRef.current = newCheck.application_form_accessible;
    }
  }, [syncSettings]);

  useEffect(() => {
    void refreshData();
    const timer = setInterval(() => {
      void refreshData();
    }, 60000);
    return () => clearInterval(timer);
  }, [refreshData]);

  const handleManualCheck = async (mockScenario?: string) => {
    setChecking(true);
    try {
      const res = await triggerManualCheck(backendSource, syncSettings, mockScenario);
      showToast(res.message, res.ok ? 'success' : 'info');
      if (res.ok) {
        await refreshData();
      }
    } finally {
      setChecking(false);
    }
  };

  const handleSaveConfig = async (next: MonitorConfig) => {
    const res = await saveMonitorConfig(next, backendSource, syncSettings);
    if (res.config) setConfig(res.config);
    showToast(res.message, res.ok ? 'success' : 'error');
    await refreshData();
  };

  const handleSaveSync = (next: RemoteSyncSettings) => {
    saveRemoteSyncSettings(next);
    setSyncSettings(next);
  };

  const handleTestNotification = async () => {
    setTestingNotification(true);
    try {
      const localFired = await showLocalSystemNotification(
        'CM KAMAL Monitor — Test Alert',
        'Mobile browser notifications are active on this device.',
        'https://cmkamal.up.gov.in/',
        'high'
      );

      if (backendSource === 'local-api') {
        const resp = await fetch('./api/test-notification', { method: 'POST', body: '{}' });
        if (resp.ok) {
          showToast('Test notification dispatched via local backend & browser.', 'success');
          await refreshData();
          return;
        }
      }

      if (localFired) {
        showToast('Browser test notification displayed!', 'success');
      } else {
        showToast(
          'Enable Browser Notification Permission in Admin Settings first to preview mobile alerts.',
          'info'
        );
      }
    } finally {
      setTestingNotification(false);
    }
  };

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
      showToast('CM KAMAL Monitor installed to your Home Screen!', 'success');
    }
  };

  const navItems: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'assistant', label: 'Apply Guide', icon: ClipboardList },
    { id: 'notifications', label: 'Alerts', icon: Bell },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-20 md:pb-8">
      {/* Top App Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-600/25 shrink-0">
              <Shield className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold tracking-tight truncate">
                CM KAMAL AI PORTAL MONITOR
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                cmkamal.up.gov.in • 24/7 Cloud Watchdog ({backendSource})
              </p>
            </div>
          </div>

          {/* Desktop Tab Bar */}
          <nav className="hidden md:flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-900 p-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                  {item.id === 'notifications' && notifications.length > 0 && (
                    <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] text-white">
                      {notifications.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {installPrompt && (
              <button
                type="button"
                onClick={handleInstallPwa}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white transition"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Install App</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label="Toggle dark or light theme"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-500/40 transition"
            >
              {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-700" />}
            </button>
          </div>
        </div>
      </header>

      {/* Toast Feedback */}
      {toast && (
        <div className="mx-auto max-w-7xl w-full px-4 sm:px-6 pt-3">
          <div
            className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-medium ${
              toast.tone === 'success'
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-200'
                : toast.tone === 'error'
                ? 'border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-200'
                : 'border-indigo-500/40 bg-indigo-500/15 text-indigo-700 dark:text-indigo-200'
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto max-w-7xl w-full flex-1 px-4 sm:px-6 py-5 space-y-6">
        {activeTab === 'dashboard' && (
          <>
            <StatusHero
              latest={latest}
              checking={checking}
              onManualCheck={() => handleManualCheck()}
              onOpenAssistant={() => setActiveTab('assistant')}
            />
            <MetricsGrid latest={latest} />
            <PageMonitorGrid check={latest?.latest_check || null} />
            <ChartsPanel history={history} />
            <ErrorLogsPanel history={history} />
          </>
        )}

        {activeTab === 'assistant' && (
          <ApplicationAssistant latestCheck={latest?.latest_check || null} />
        )}

        {activeTab === 'notifications' && (
          <NotificationHistory
            notifications={notifications}
            onSendTestNotification={handleTestNotification}
            testingNotification={testingNotification}
          />
        )}

        {activeTab === 'settings' && (
          <AdminSettings
            config={config}
            syncSettings={syncSettings}
            backendSource={backendSource}
            onSaveConfig={handleSaveConfig}
            onSaveSyncSettings={handleSaveSync}
            onManualCheck={handleManualCheck}
            checking={checking}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md safe-bottom">
        <div className="grid grid-cols-4 gap-1 px-2 pt-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center min-h-[52px] rounded-xl text-[11px] font-semibold transition ${
                  active
                    ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-500/10'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="h-5 w-5 mb-0.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default App;
