import React from 'react';
import {
  Activity,
  CheckCircle,
  Clock,
  FileCheck2,
  Gauge,
  Globe,
  Timer,
  TrendingUp,
  XOctagon,
} from 'lucide-react';
import type { LatestBundle } from '../types';
import { STATUS_STYLES, formatRelativeTime } from '../utils/format';

interface MetricsGridProps {
  latest: LatestBundle | null;
}

export const MetricsGrid: React.FC<MetricsGridProps> = ({ latest }) => {
  const check = latest?.latest_check || null;
  const stats = latest?.stats || {
    total_checks: 0,
    successful_checks: 0,
    failed_checks: 0,
    uptime_percentage: 0,
  };

  const cards = [
    {
      label: 'Live Website Status',
      value: check ? (check.portal_accessible ? 'Online' : 'Inaccessible') : 'Pending',
      sub: check ? STATUS_STYLES[check.overall_status].label : 'Awaiting first check',
      icon: Globe,
      accent: check?.portal_accessible
        ? 'text-emerald-600 dark:text-emerald-400'
        : 'text-rose-600 dark:text-rose-400',
    },
    {
      label: 'Application Status',
      value: check
        ? check.application_form_accessible
          ? 'Open & Ready'
          : check.registration_open
          ? 'Reg Visible'
          : 'Unavailable'
        : 'Unknown',
      sub: check?.apply_button_available ? 'Apply CTA detected' : 'Form not open yet',
      icon: FileCheck2,
      accent: check?.application_form_accessible
        ? 'text-emerald-600 dark:text-emerald-400'
        : 'text-amber-600 dark:text-amber-400',
    },
    {
      label: 'Website Response Time',
      value:
        check?.homepage_response_time_ms != null
          ? `${Math.round(check.homepage_response_time_ms)} ms`
          : '—',
      sub:
        check?.homepage_response_time_ms != null
          ? check.homepage_response_time_ms > 4000
            ? 'Slow (>4000 ms)'
            : 'Healthy latency'
          : 'No measurement yet',
      icon: Gauge,
      accent: 'text-indigo-600 dark:text-indigo-400',
    },
    {
      label: 'Uptime Percentage',
      value: `${stats.uptime_percentage}%`,
      sub: `${stats.total_checks} total checks logged`,
      icon: TrendingUp,
      accent: 'text-cyan-600 dark:text-cyan-400',
    },
    {
      label: 'Total Successful Checks',
      value: String(stats.successful_checks),
      sub: 'Homepage reachable cleanly',
      icon: CheckCircle,
      accent: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      label: 'Total Failed Checks',
      value: String(stats.failed_checks),
      sub: '403 / 5xx / timeout / DNS',
      icon: XOctagon,
      accent: 'text-rose-600 dark:text-rose-400',
    },
    {
      label: 'Last Checked',
      value: check ? formatRelativeTime(check.checked_at) : 'Never',
      sub: check?.checked_at_ist || 'Run first check',
      icon: Clock,
      accent: 'text-slate-600 dark:text-slate-300',
    },
    {
      label: 'Schedule Cadence',
      value: latest?.monitoring_enabled
        ? `Every ${latest.check_interval_minutes || 10}m`
        : 'Paused',
      sub: 'GitHub Actions background cron',
      icon: Timer,
      accent: 'text-violet-600 dark:text-violet-400',
    },
    {
      label: 'Form Availability',
      value: check?.application_form_accessible ? 'Accessible' : 'Locked / Down',
      sub: `Nav links found: ${check?.discovered_links_count ?? 0}`,
      icon: Activity,
      accent: check?.application_form_accessible
        ? 'text-emerald-600 dark:text-emerald-400'
        : 'text-slate-500 dark:text-slate-400',
    },
  ];

  return (
    <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 shadow-sm hover:border-indigo-500/40 transition"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {card.label}
              </span>
              <Icon className={`h-4 w-4 ${card.accent}`} />
            </div>
            <div className={`mt-2 text-2xl font-bold tracking-tight ${card.accent}`}>
              {card.value}
            </div>
            <div className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
              {card.sub}
            </div>
          </div>
        );
      })}
    </section>
  );
};
