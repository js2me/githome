import { getLocale, t } from '@/shared/lib/i18n';
import { DAY, HOUR, type Period } from './dashboard';

export const PERIOD_KEYS = {
  7: 'analytics.last7Days',
  30: 'analytics.last30Days',
  90: 'analytics.last90Days',
  180: 'analytics.last180Days',
} as const satisfies Record<Period, string>;

export function formatDate(time: number, year = false) {
  return new Date(time).toLocaleDateString(getLocale(), {
    day: 'numeric',
    month: 'short',
    year: year ? 'numeric' : undefined,
    timeZone: 'UTC',
  });
}

export const formatNumber = (value: number) =>
  value.toLocaleString(getLocale());

export function formatPercent(part: number, total: number) {
  return total
    ? (part / total).toLocaleString(getLocale(), {
        style: 'percent',
        maximumFractionDigits: 1,
      })
    : '—';
}

export function formatDuration(duration: number | null) {
  if (duration === null) return '—';
  if (duration < 60_000) return t('analytics.underOneMinute');
  const [value, unit] =
    duration >= DAY
      ? ([duration / DAY, 'day'] as const)
      : duration >= HOUR
        ? ([duration / HOUR, 'hour'] as const)
        : ([duration / 60_000, 'minute'] as const);
  return value.toLocaleString(getLocale(), {
    style: 'unit',
    unit,
    unitDisplay: 'short',
    maximumFractionDigits: unit === 'minute' ? 0 : 1,
  });
}

export function formatFiles(files: number | null, capped: boolean) {
  return files === null ? '—' : `${formatNumber(files)}${capped ? '+' : ''}`;
}
