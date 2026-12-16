import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { LatestBundle } from '../types';
import { STATUS_STYLES, formatCountdown, formatRelativeTime } from '../utils/format';

interface StatusHeroProps {
  latest: LatestBundle | null;
  checking: boolean;
  onManualCheck: () => void;
  onOpenAssistant: () => void;
}

export const StatusHero: React.FC<StatusHeroProps> = ({
  latest,
  checking,
  onManualCheck,
  onOpenAssistant,
}) => {
  const [countdownText, setCountdownText] = useState('—');

  const check = latest?.latest_check || null;
  const status = check?.overall_status || 'YELLOW';
  const style = check ? STATUS_STYLES[status] : STATUS_STYLES.YELLOW;

  useEffect(() => {
    const updateCountdown = () => {
      if (!latest?.monitoring_enabled) {
        setCountdownText('Paused');
        return;
      }
      if (!latest?.next_scheduled_check) {
        setCountdownText('Every 10 min');
        return;
      }
      const diffSec = Math.floor(
        (new Date(latest.next_scheduled_check).getTime() - Date.now()) / 1000
      );
      setCountdownText(formatCountdown(diffSec));
    };
    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [latest?.next_scheduled_check, latest?.monitoring_enabled]);

  const StatusIcon =
    status === 'GREEN'
      ? CheckCircle2
      : status === 'ORANGE'
      ? AlertTriangle
      : status === 'RED'
      ? XCircle
      : ShieldAlert;

  return (
    <section
      className={`relative overflow-hidden rounded-2xl border bg-white dark:bg-slate-900/90 p-5 sm:p-6 shadow-lg ${style.border} ${style.glow}`}
    >
      <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${style.cardTint}`} />

      <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-3 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold tracking-wider ${style.badgeBg}`}
            >
              <span className={`h-2.5 w-2.5 rounded-full animate-pulse ${style.dot}`} />
              {check ? style.label : 'AWAITING FIRST CHECK'}
            </span>
            {check?.primary_http_code && (
              <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-xs font-mono font-semibold text-slate-700 dark:text-slate-300">
                HTTP {check.primary_http_code}
              </span>
            )}
            {check?.cloudfront_detected && (
              <span className="rounded-full bg-rose-500/15 px-2.5 py-1 text-xs font-semibold text-rose-600 dark:text-rose-300">
                CloudFront / WAF Error
              </span>
            )}
            {check?.is_mock && (
              <span className="rounded-full bg-indigo-500/15 px-2.5 py-1 text-xs font-semibold text-indigo-600 dark:text-indigo-300">
                Simulated Test Check
              </span>
            )}
          </div>

          <div className="flex items-start gap-3">
            <StatusIcon className={`mt-0.5 h-7 w-7 shrink-0 ${style.text}`} />
            <div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {check
                  ? check.status_headline
                  : 'Ready to Start Monitoring cmkamal.up.gov.in'}
              </h2>
              <p className="mt-1.5 text-sm sm:text-base leading-relaxed text-slate-600 dark:text-slate-300">
                {check
                  ? check.status_explanation
                  : 'Tap "Run Check Now" (when local API or GitHub PAT is connected) or wait for the automated 10-minute GitHub Actions schedule.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-indigo-500" />
              Last checked:{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {check ? `${formatRelativeTime(check.checked_at)} (${check.checked_at_ist})` : 'Not yet'}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-indigo-500" />
              Next check:{' '}
              <strong className="font-mono text-slate-800 dark:text-slate-200">
                {countdownText}
              </strong>
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0">
          {check?.application_form_accessible ? (
            <button
              onClick={onOpenAssistant}
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] px-6 py-3.5 text-base font-bold text-white shadow-lg shadow-emerald-600/30 transition animate-pulse-slow"
            >
              <CheckCircle2 className="h-5 w-5" />
              Apply Now (Manual Guide)
            </button>
          ) : (
            <a
              href="https://cmkamal.up.gov.in/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-5 py-3 text-sm font-semibold text-white shadow-md shadow-indigo-600/20 transition"
            >
              <ExternalLink className="h-4 w-4" />
              Visit Official Portal
            </a>
          )}

          <button
            onClick={onManualCheck}
            disabled={checking}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 px-5 py-3 text-sm font-semibold text-slate-800 dark:text-slate-100 transition disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'Checking Portal...' : 'Run Check Now'}
          </button>
        </div>
      </div>
    </section>
  );
};
