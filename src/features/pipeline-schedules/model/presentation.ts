import { getLocale, t } from '@/shared/lib/i18n';
import type { Schedule } from './api';

export const intervals = [
  ['0 * * * *', 'schedule.hourly'],
  ['0 0 * * *', 'schedule.daily'],
  ['0 9 * * 1-5', 'schedule.weekdays'],
  ['0 0 * * 1', 'schedule.weekly'],
] as const;

export function frequency(cron: string) {
  const option = intervals.find(([value]) => value === cron.trim());
  return option ? t(option[1]) : cron;
}

export function nextRun(item: Schedule) {
  if (!item.active || !item.next_run_at) return;
  const date = new Date(item.next_run_at);
  if (!Number.isFinite(date.getTime())) return;
  const format = (timeZone?: string) =>
    date.toLocaleString(getLocale(), {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone,
      timeZoneName: 'short',
    });
  try {
    return format(item.cron_timezone);
  } catch {
    // GitLab also supports Rails zone names unknown to Intl.
    return format();
  }
}

export function zones(current?: string) {
  const supported =
    typeof Intl.supportedValuesOf === 'function'
      ? Intl.supportedValuesOf('timeZone')
      : [];
  return Array.from(new Set(['UTC', current ?? 'UTC', ...supported]));
}

export function filterSchedules(items: Schedule[], search: string) {
  const query = search.trim().toLowerCase();
  if (!query) return items;
  return items.filter((item) =>
    [
      item.description,
      item.ref,
      item.owner?.username,
      item.cron,
      item.cron_timezone,
      `#${item.id}`,
    ].some((value) => value?.toLowerCase().includes(query)),
  );
}
