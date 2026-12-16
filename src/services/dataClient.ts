import type {
  LatestBundle,
  MonitorConfig,
  MonitoringCheckRecord,
  NotificationRecord,
  RemoteSyncSettings,
} from '../types';

const REMOTE_SYNC_STORAGE_KEY = 'cmkamal_remote_sync_v1';

export const DEFAULT_REMOTE_SYNC: RemoteSyncSettings = {
  mode: 'auto',
  githubOwner: '',
  githubRepo: '',
  githubBranch: 'main',
  githubPat: '',
  supabaseUrl: '',
  supabaseAnonKey: '',
  vapidPublicKey: '',
};

export function loadRemoteSyncSettings(): RemoteSyncSettings {
  try {
    const raw = localStorage.getItem(REMOTE_SYNC_STORAGE_KEY);
    if (!raw) return inferGitHubFromLocation(DEFAULT_REMOTE_SYNC);
    const parsed = JSON.parse(raw);
    return inferGitHubFromLocation({ ...DEFAULT_REMOTE_SYNC, ...parsed });
  } catch {
    return inferGitHubFromLocation(DEFAULT_REMOTE_SYNC);
  }
}

export function saveRemoteSyncSettings(settings: RemoteSyncSettings): void {
  localStorage.setItem(REMOTE_SYNC_STORAGE_KEY, JSON.stringify(settings));
}

function inferGitHubFromLocation(base: RemoteSyncSettings): RemoteSyncSettings {
  if (base.githubOwner && base.githubRepo) return base;
  if (typeof window === 'undefined') return base;
  const host = window.location.hostname;
  if (host.endsWith('.github.io')) {
    const owner = host.split('.')[0];
    const pathParts = window.location.pathname.split('/').filter(Boolean);
    const repo = pathParts[0] || `${owner}.github.io`;
    return { ...base, githubOwner: owner, githubRepo: repo };
  }
  return base;
}

async function fetchJsonSafe<T>(url: string): Promise<T | null> {
  try {
    const resp = await fetch(url, { cache: 'no-store' });
    if (!resp.ok) return null;
    return (await resp.json()) as T;
  } catch {
    return null;
  }
}

export async function isLocalBackendAvailable(): Promise<boolean> {
  const health = await fetchJsonSafe<{ ok: boolean }>('./api/health');
  return Boolean(health?.ok);
}

function buildGitHubRawBase(sync: RemoteSyncSettings): string | null {
  if (!sync.githubOwner || !sync.githubRepo) return null;
  const branch = sync.githubBranch || 'main';
  return `https://raw.githubusercontent.com/${sync.githubOwner}/${sync.githubRepo}/${branch}/public/data`;
}

export async function fetchAllMonitoringData(sync: RemoteSyncSettings): Promise<{
  latest: LatestBundle | null;
  history: MonitoringCheckRecord[];
  notifications: NotificationRecord[];
  config: MonitorConfig | null;
  backendSource: 'local-api' | 'supabase' | 'github-raw' | 'static-bundle';
}> {
  const cacheBust = `?t=${Date.now()}`;

  // 1. Try local Python API if available (or mode === 'local')
  if (sync.mode === 'local' || sync.mode === 'auto') {
    const localOk = await isLocalBackendAvailable();
    if (localOk) {
      const [latest, history, notifications, config] = await Promise.all([
        fetchJsonSafe<LatestBundle>(`./api/status${cacheBust}`),
        fetchJsonSafe<MonitoringCheckRecord[]>(`./api/history${cacheBust}`),
        fetchJsonSafe<NotificationRecord[]>(`./api/notifications${cacheBust}`),
        fetchJsonSafe<MonitorConfig>(`./api/config${cacheBust}`),
      ]);
      return {
        latest,
        history: history || [],
        notifications: notifications || [],
        config,
        backendSource: 'local-api',
      };
    }
  }

  // 2. Try Supabase REST API if configured
  if ((sync.mode === 'supabase' || sync.mode === 'auto') && sync.supabaseUrl && sync.supabaseAnonKey) {
    const base = sync.supabaseUrl.replace(/\/$/, '');
    const headers = {
      apikey: sync.supabaseAnonKey,
      Authorization: `Bearer ${sync.supabaseAnonKey}`,
    };
    try {
      const [checksResp, notifResp, cfgResp] = await Promise.all([
        fetch(`${base}/rest/v1/monitoring_checks?select=payload&order=checked_at.desc&limit=500`, { headers }),
        fetch(`${base}/rest/v1/notification_history?select=payload&order=created_at.desc&limit=200`, { headers }),
        fetch(`${base}/rest/v1/monitor_settings?id=eq.1&select=config`, { headers }),
      ]);
      if (checksResp.ok) {
        const checksRows = (await checksResp.json()) as Array<{ payload: MonitoringCheckRecord }>;
        const history = checksRows.map((r) => r.payload);
        const latestCheck = history[0] || null;
        const cfgRows = cfgResp.ok ? ((await cfgResp.json()) as Array<{ config: MonitorConfig }>) : [];
        const config = cfgRows[0]?.config || null;
        const notifRows = notifResp.ok
          ? ((await notifResp.json()) as Array<{ payload: NotificationRecord }>)
          : [];

        const total = history.length;
        const okCount = history.filter((h) => h.portal_accessible).length;
        const interval = config?.check_interval_minutes || 10;
        const nextCheck = latestCheck
          ? new Date(new Date(latestCheck.checked_at).getTime() + interval * 60000).toISOString()
          : null;

        return {
          latest: {
            generated_at: latestCheck?.checked_at || null,
            next_scheduled_check: nextCheck,
            monitoring_enabled: config?.monitoring_enabled ?? true,
            check_interval_minutes: interval,
            stats: {
              total_checks: total,
              successful_checks: okCount,
              failed_checks: total - okCount,
              uptime_percentage: total ? Number(((okCount / total) * 100).toFixed(2)) : 0,
            },
            latest_check: latestCheck,
          },
          history,
          notifications: notifRows.map((r) => r.payload),
          config,
          backendSource: 'supabase',
        };
      }
    } catch {
      // Fallback cleanly to GitHub Raw / static JSON
    }
  }

  // 3. Try GitHub Raw (instant live updates after each cron run without waiting for Pages rebuild)
  const rawBase = buildGitHubRawBase(sync);
  if ((sync.mode === 'github' || sync.mode === 'auto') && rawBase) {
    const [latest, history, notifications, config] = await Promise.all([
      fetchJsonSafe<LatestBundle>(`${rawBase}/latest.json${cacheBust}`),
      fetchJsonSafe<MonitoringCheckRecord[]>(`${rawBase}/history.json${cacheBust}`),
      fetchJsonSafe<NotificationRecord[]>(`${rawBase}/notifications.json${cacheBust}`),
      fetchJsonSafe<MonitorConfig>(`${rawBase}/config.json${cacheBust}`),
    ]);
    if (latest) {
      return {
        latest,
        history: history || [],
        notifications: notifications || [],
        config,
        backendSource: 'github-raw',
      };
    }
  }

  // 4. Fallback to bundled ./data/*.json
  const [latest, history, notifications, config] = await Promise.all([
    fetchJsonSafe<LatestBundle>(`./data/latest.json${cacheBust}`),
    fetchJsonSafe<MonitoringCheckRecord[]>(`./data/history.json${cacheBust}`),
    fetchJsonSafe<NotificationRecord[]>(`./data/notifications.json${cacheBust}`),
    fetchJsonSafe<MonitorConfig>(`./data/config.json${cacheBust}`),
  ]);

  return {
    latest,
    history: history || [],
    notifications: notifications || [],
    config,
    backendSource: 'static-bundle',
  };
}

export async function triggerManualCheck(
  backendSource: string,
  sync: RemoteSyncSettings,
  mockScenario?: string
): Promise<{ ok: boolean; message: string }> {
  if (backendSource === 'local-api') {
    const resp = await fetch('./api/check-now', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(mockScenario ? { mock_scenario: mockScenario } : {}),
    });
    if (!resp.ok) {
      return { ok: false, message: `Local check failed (HTTP ${resp.status})` };
    }
    return { ok: true, message: mockScenario ? `Simulated '${mockScenario}' check completed.` : 'Live portal check completed.' };
  }

  if (sync.githubOwner && sync.githubRepo && sync.githubPat) {
    const resp = await fetch(
      `https://api.github.com/repos/${sync.githubOwner}/${sync.githubRepo}/actions/workflows/monitor.yml/dispatches`,
      {
        method: 'POST',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${sync.githubPat}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ref: sync.githubBranch || 'main' }),
      }
    );
    if (resp.status === 204) {
      return {
        ok: true,
        message: 'GitHub Actions manual check dispatched! Data will refresh in ~30–45 seconds.',
      };
    }
    return {
      ok: false,
      message: `GitHub API returned HTTP ${resp.status}. Check repo name & PAT Actions write permission.`,
    };
  }

  return {
    ok: false,
    message: 'Run the local Python server for direct browser checks, or add a GitHub PAT (Actions: write) in Admin Settings to trigger GitHub Actions remotely.',
  };
}

export async function saveMonitorConfig(
  config: MonitorConfig,
  backendSource: string,
  sync: RemoteSyncSettings
): Promise<{ ok: boolean; message: string; config?: MonitorConfig }> {
  if (backendSource === 'local-api') {
    const resp = await fetch('./api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    });
    if (resp.ok) {
      return { ok: true, message: 'Settings saved to local monitoring backend.', config: await resp.json() };
    }
  }

  if (sync.supabaseUrl && sync.supabaseAnonKey) {
    const base = sync.supabaseUrl.replace(/\/$/, '');
    const resp = await fetch(`${base}/rest/v1/monitor_settings`, {
      method: 'POST',
      headers: {
        apikey: sync.supabaseAnonKey,
        Authorization: `Bearer ${sync.supabaseAnonKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify({ id: 1, config, updated_at: new Date().toISOString() }),
    });
    if (resp.ok) {
      return { ok: true, message: 'Settings synced to Supabase Free Tier.', config };
    }
  }

  localStorage.setItem('cmkamal_local_config_fallback', JSON.stringify(config));
  return {
    ok: true,
    message: 'Settings saved locally in browser. Connect Local API or Supabase for cloud worker sync.',
    config,
  };
}

export async function registerPushSubscription(
  subscription: PushSubscription,
  backendSource: string,
  sync: RemoteSyncSettings
): Promise<{ ok: boolean; message: string }> {
  const jsonSub = subscription.toJSON();
  if (backendSource === 'local-api') {
    const resp = await fetch('./api/push-subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscription: jsonSub }),
    });
    if (resp.ok) {
      return { ok: true, message: 'Device registered for background Web Push alerts.' };
    }
  }

  if (sync.supabaseUrl && sync.supabaseAnonKey) {
    const base = sync.supabaseUrl.replace(/\/$/, '');
    const resp = await fetch(`${base}/rest/v1/push_subscriptions`, {
      method: 'POST',
      headers: {
        apikey: sync.supabaseAnonKey,
        Authorization: `Bearer ${sync.supabaseAnonKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify({
        endpoint: jsonSub.endpoint,
        subscription: jsonSub,
        updated_at: new Date().toISOString(),
      }),
    });
    if (resp.ok) {
      return { ok: true, message: 'Android/Browser Push subscription synced to Supabase.' };
    }
  }

  return {
    ok: true,
    message: 'Browser notifications enabled! Copy the Subscription JSON below into GitHub Secret PUSH_SUBSCRIPTION_JSON (or connect Supabase) for background alerts when closed.',
  };
}
