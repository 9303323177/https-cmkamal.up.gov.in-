import React, { useState } from 'react';
import type { MonitoringCheckRecord, StatusLevel } from '../types';

interface ChartsPanelProps {
  history: MonitoringCheckRecord[];
}

const STATUS_BAR_COLORS: Record<StatusLevel, string> = {
  GREEN: 'bg-emerald-500',
  YELLOW: 'bg-amber-400',
  ORANGE: 'bg-orange-500',
  RED: 'bg-rose-500',
};

export const ChartsPanel: React.FC<ChartsPanelProps> = ({ history }) => {
  const recent = [...history].slice(0, 24).reverse();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const latencies = recent
    .map((h) => h.homepage_response_time_ms)
    .filter((v): v is number => typeof v === 'number');
  const maxLatency = Math.max(4500, ...(latencies.length ? latencies : [1000]));

  const counts = history.reduce(
    (acc, item) => {
      acc[item.overall_status] = (acc[item.overall_status] || 0) + 1;
      return acc;
    },
    { GREEN: 0, YELLOW: 0, ORANGE: 0, RED: 0 } as Record<StatusLevel, number>
  );

  const chartW = 640;
  const chartH = 180;
  const padX = 18;
  const padY = 16;
  const innerW = chartW - padX * 2;
  const innerH = chartH - padY * 2;

  const points = recent.map((item, idx) => {
    const x =
      recent.length <= 1
        ? padX + innerW / 2
        : padX + (idx / (recent.length - 1)) * innerW;
    const val = item.homepage_response_time_ms ?? maxLatency;
    const y = padY + innerH - Math.min(1, val / maxLatency) * innerH;
    return { x, y, item };
  });

  const polylinePoints = points.map((p) => `${p.x},${p.y}`).join(' ');
  const slowLineY = padY + innerH - (4000 / maxLatency) * innerH;
  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : points[points.length - 1];

  return (
    <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Response Time Trend (Last {recent.length} Checks)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Dashed orange line marks 4,000 ms slow-response threshold
            </p>
          </div>
          {activePoint && (
            <div className="rounded-lg bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs font-mono text-slate-700 dark:text-slate-200">
              {activePoint.item.homepage_response_time_ms != null
                ? `${Math.round(activePoint.item.homepage_response_time_ms)} ms`
                : 'Timeout'}{' '}
              • {activePoint.item.overall_status}
            </div>
          )}
        </div>

        {recent.length === 0 ? (
          <div className="flex h-44 items-center justify-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-sm text-slate-500">
            No check history yet. Run a check to plot response latency.
          </div>
        ) : (
          <div className="w-full overflow-hidden">
            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-48">
              <line
                x1={padX}
                y1={slowLineY}
                x2={chartW - padX}
                y2={slowLineY}
                stroke="#f97316"
                strokeWidth="1.5"
                strokeDasharray="6 4"
                opacity="0.7"
              />
              {points.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#6366f1"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={polylinePoints}
                />
              )}
              {points.map((pt, idx) => {
                const fill =
                  pt.item.overall_status === 'GREEN'
                    ? '#10b981'
                    : pt.item.overall_status === 'YELLOW'
                    ? '#fbbf24'
                    : pt.item.overall_status === 'ORANGE'
                    ? '#f97316'
                    : '#f43f5e';
                return (
                  <g key={pt.item.id}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={hoveredIdx === idx ? 6 : 4}
                      fill={fill}
                      stroke="#0f172a"
                      strokeWidth="1.5"
                      className="cursor-pointer transition-all"
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onClick={() => setHoveredIdx(idx)}
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 sm:p-5 flex flex-col justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Availability Timeline
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Recent status blocks (oldest → newest)
          </p>

          <div className="mt-4 flex flex-wrap gap-1.5">
            {recent.length === 0 ? (
              <span className="text-xs text-slate-500">No timeline blocks yet.</span>
            ) : (
              recent.map((item) => (
                <div
                  key={item.id}
                  title={`${item.overall_status} • ${item.checked_at_ist}`}
                  className={`h-7 w-3 rounded-sm ${STATUS_BAR_COLORS[item.overall_status]}`}
                />
              ))
            )}
          </div>
        </div>

        <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
          {(['GREEN', 'YELLOW', 'ORANGE', 'RED'] as StatusLevel[]).map((lvl) => (
            <div key={lvl} className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                <span className={`h-2.5 w-2.5 rounded-full ${STATUS_BAR_COLORS[lvl]}`} />
                {lvl}
              </span>
              <span className="font-mono font-semibold text-slate-900 dark:text-white">
                {counts[lvl]} checks
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
