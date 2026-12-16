import type { StatusLevel } from '../types';

export function formatRelativeTime(isoDate: string | null | undefined): string {
  if (!isoDate) return 'Never';
  const target = new Date(isoDate).getTime();
  if (Number.isNaN(target)) return 'Unknown';
  const diffSec = Math.round((Date.now() - target) / 1000);
  if (diffSec < 0) return formatCountdown(-diffSec);
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ${diffMin % 60}m ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export function formatCountdown(secondsRemaining: number): string {
  if (secondsRemaining <= 0) return 'Due now';
  const mins = Math.floor(secondsRemaining / 60);
  const secs = Math.floor(secondsRemaining % 60);
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    return `in ${hrs}h ${mins % 60}m`;
  }
  return `in ${mins}m ${secs.toString().padStart(2, '0')}s`;
}

export function formatIstDateTime(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

export const STATUS_STYLES: Record<
  StatusLevel,
  {
    label: string;
    badgeBg: string;
    border: string;
    glow: string;
    dot: string;
    text: string;
    cardTint: string;
  }
> = {
  GREEN: {
    label: 'GREEN • READY',
    badgeBg: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40',
    border: 'border-emerald-500/50',
    glow: 'shadow-emerald-500/20',
    dot: 'bg-emerald-500',
    text: 'text-emerald-600 dark:text-emerald-400',
    cardTint: 'from-emerald-500/10 via-emerald-500/5 to-transparent',
  },
  YELLOW: {
    label: 'YELLOW • FORM UNAVAILABLE',
    badgeBg: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40',
    border: 'border-amber-500/50',
    glow: 'shadow-amber-500/15',
    dot: 'bg-amber-400',
    text: 'text-amber-600 dark:text-amber-400',
    cardTint: 'from-amber-500/10 via-amber-500/5 to-transparent',
  },
  ORANGE: {
    label: 'ORANGE • DEGRADED / SLOW',
    badgeBg: 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/40',
    border: 'border-orange-500/50',
    glow: 'shadow-orange-500/15',
    dot: 'bg-orange-500',
    text: 'text-orange-600 dark:text-orange-400',
    cardTint: 'from-orange-500/10 via-orange-500/5 to-transparent',
  },
  RED: {
    label: 'RED • INACCESSIBLE',
    badgeBg: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40',
    border: 'border-rose-500/50',
    glow: 'shadow-rose-500/15',
    dot: 'bg-rose-500',
    text: 'text-rose-600 dark:text-rose-400',
    cardTint: 'from-rose-500/10 via-rose-500/5 to-transparent',
  },
};
