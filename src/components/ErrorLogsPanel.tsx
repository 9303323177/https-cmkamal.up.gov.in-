import React from 'react';
import { AlertCircle, CheckCircle2, CloudOff, WifiOff } from 'lucide-react';
import type { MonitoringCheckRecord } from '../types';
import { formatRelativeTime } from '../utils/format';

interface ErrorLogsPanelProps {
  history: MonitoringCheckRecord[];
}

export const ErrorLogsPanel: React.FC<ErrorLogsPanelProps> = ({ history }) => {
  const errorLogs = history
    .filter(
      (h) =>
        h.overall_status === 'RED' ||
        h.overall_status === 'ORANGE' ||
        h.cloudfront_detected ||
        h.server_overload_detected
    )
    .slice(0, 12);

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            Recent Error & Degradation Logs
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Captures HTTP 403 CloudFront blocks, 5xx overload, DNS failures, and connection timeouts
          </p>
        </div>
        <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
          {errorLogs.length} incidents
        </span>
      </div>

      {errorLogs.length === 0 ? (
        <div className="flex items-center gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          No recent errors or CloudFront blocks recorded in the monitored window.
        </div>
      ) : (
        <div className="space-y-2.5">
          {errorLogs.map((log) => (
            <div
              key={log.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3 text-xs sm:text-sm"
            >
              <div className="flex items-start gap-2.5">
                {log.cloudfront_detected ? (
                  <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                ) : log.error_category === 'timeout' || log.error_category === 'dns_failure' ? (
                  <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" />
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2 font-semibold text-slate-900 dark:text-white">
                    <span>{log.status_headline}</span>
                    {log.primary_http_code && (
                      <span className="rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-[11px] text-rose-600 dark:text-rose-300">
                        HTTP {log.primary_http_code}
                      </span>
                    )}
                    {log.cloudfront_detected && (
                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] text-amber-700 dark:text-amber-300">
                        CloudFront
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                    {log.status_explanation}
                  </p>
                </div>
              </div>

              <div className="text-left sm:text-right shrink-0 font-mono text-xs text-slate-500 dark:text-slate-400">
                <div>{log.checked_at_ist}</div>
                <div>{formatRelativeTime(log.checked_at)}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
