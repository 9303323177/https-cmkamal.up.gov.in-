import React from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  Globe,
  SearchCheck,
  ShieldX,
  UserPlus,
} from 'lucide-react';
import type { MonitoringCheckRecord, PageCheckResult } from '../types';

interface PageMonitorGridProps {
  check: MonitoringCheckRecord | null;
}

const DEFAULT_KEYS = [
  { key: 'homepage', title: 'Official Homepage', icon: Globe },
  { key: 'registration', title: 'Applicant Registration Page', icon: UserPlus },
  { key: 'application_form', title: 'Application Form Page', icon: FileText },
  { key: 'application_status', title: 'Application Status Page', icon: SearchCheck },
];

export const PageMonitorGrid: React.FC<PageMonitorGridProps> = ({ check }) => {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            Public Portal Endpoints Monitor
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Sub-pages are discovered strictly from official homepage navigation links (no hidden URL guessing).
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {DEFAULT_KEYS.map(({ key, title, icon: Icon }) => {
          const page: PageCheckResult | undefined = check?.pages?.[key];
          const isOk = Boolean(page && page.loaded && !page.blocked_by_error);
          const isNotDiscovered = page?.error_type === 'not_discovered';

          return (
            <div
              key={key}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`rounded-lg p-2 ${
                      isOk
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : isNotDiscovered
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                        : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h4 className="font-semibold text-slate-900 dark:text-white text-sm sm:text-base">
                      {title}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[240px] sm:max-w-[320px]">
                      {page?.url || 'Not yet linked in public navigation'}
                    </p>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    isOk
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : isNotDiscovered
                      ? 'bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {isOk ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Loaded
                    </>
                  ) : isNotDiscovered ? (
                    'Not Listed'
                  ) : (
                    <>
                      <ShieldX className="h-3.5 w-3.5" /> Blocked
                    </>
                  )}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 dark:bg-slate-950/60 p-2.5 text-xs">
                <div>
                  <span className="text-slate-400 block">HTTP Code</span>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {page?.status_code ?? '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Latency</span>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {page?.response_time_ms != null ? `${Math.round(page.response_time_ms)} ms` : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Form / Apply</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {page?.form_accessible
                      ? 'Form Open'
                      : page?.apply_button_available
                      ? 'Apply CTA'
                      : page?.registration_visible
                      ? 'Reg Link'
                      : 'No'}
                  </span>
                </div>
              </div>

              {page?.error_detail && (
                <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-500/10 rounded-lg px-3 py-2">
                  {page.error_detail}
                </p>
              )}

              {page?.url && (
                <a
                  href={page.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline self-start"
                >
                  Open page in browser <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
