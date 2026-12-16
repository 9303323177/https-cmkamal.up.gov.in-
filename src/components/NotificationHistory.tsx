import React, { useState } from 'react';
import { Bell, BellRing, Mail, Send, Smartphone } from 'lucide-react';
import type { NotificationRecord } from '../types';
import { formatRelativeTime } from '../utils/format';

interface NotificationHistoryProps {
  notifications: NotificationRecord[];
  onSendTestNotification: () => void;
  testingNotification: boolean;
}

const EVENT_FILTERS = [
  { id: 'all', label: 'All Alerts' },
  { id: 'application_form_accessible', label: 'Form Live (Priority)' },
  { id: 'website_accessible', label: 'Website Up' },
  { id: 'registration_opened', label: 'Registration' },
  { id: 'website_crashed', label: 'Crashes' },
  { id: 'status_page_available', label: 'Status Page' },
];

export const NotificationHistory: React.FC<NotificationHistoryProps> = ({
  notifications,
  onSendTestNotification,
  testingNotification,
}) => {
  const [filter, setFilter] = useState('all');

  const filtered =
    filter === 'all'
      ? notifications
      : notifications.filter((n) => n.event_type === filter);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BellRing className="h-5 w-5 text-indigo-500" />
            Notification History
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Instant alerts dispatched across Android Web Push, Email, and Telegram.
          </p>
        </div>

        <button
          type="button"
          onClick={onSendTestNotification}
          disabled={testingNotification}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white transition disabled:opacity-60"
        >
          <Bell className="h-4 w-4" />
          {testingNotification ? 'Sending Test...' : 'Send Test Notification'}
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {EVENT_FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            className={`min-h-[40px] rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              filter === item.id
                ? 'bg-indigo-600 text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-indigo-500/40'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          No notifications recorded for this filter yet. Priority alerts appear here automatically when portal status changes.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <div
              key={item.id}
              className={`rounded-xl border p-4 bg-white dark:bg-slate-900/70 ${
                item.priority === 'priority'
                  ? 'border-emerald-500/50 shadow-sm shadow-emerald-500/10'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                        item.priority === 'priority'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : item.priority === 'high'
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {item.priority}
                    </span>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {item.event_type}
                    </span>
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                    {item.message}
                  </p>
                </div>

                <div className="text-xs font-mono text-slate-500 dark:text-slate-400 shrink-0 sm:text-right">
                  <div>{item.created_at_ist}</div>
                  <div>{formatRelativeTime(item.created_at)}</div>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                {item.channels_attempted.map((ch) => {
                  const ok = item.channels_succeeded.includes(ch);
                  const Icon =
                    ch === 'email' ? Mail : ch === 'telegram' ? Send : Smartphone;
                  return (
                    <span
                      key={ch}
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                        ok
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {ch}: {ok ? 'sent' : item.errors?.[ch] ? 'pending setup' : 'queued'}
                    </span>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
