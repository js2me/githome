import type { Milestone } from '@/shared/api/gitlab/endpoints/projects/milestones/contracts';
import { getLocale, t } from '@/shared/lib/i18n';

export const filters = [
  'active',
  'closed',
  'overdue',
  'upcoming',
  'own',
  'inherited',
  'all',
] as const;
export type Filter = (typeof filters)[number];
export function today(now = new Date()) {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}
export function statusOf(item: Milestone, date = today()) {
  if (item.state === 'closed') return 'statusClosed';
  if (item.expired || (item.due && item.due < date)) return 'statusExpired';
  if (item.start && item.start > date) return 'statusUpcoming';
  return 'statusActive';
}
function matches(item: Milestone, filter: Filter, date: string) {
  switch (filter) {
    case 'active':
    case 'closed':
      return item.state === filter;
    case 'overdue':
      return statusOf(item, date) === 'statusExpired';
    case 'upcoming':
      return statusOf(item, date) === 'statusUpcoming';
    case 'own':
      return item.own;
    case 'inherited':
      return !item.own;
    case 'all':
      return true;
  }
}
export function searchMilestones(
  list: Milestone[],
  filter: Filter,
  query: string,
  date = today(),
) {
  const text = query.trim().toLowerCase();
  const rank = (row: Milestone) =>
    text && row.title.toLowerCase() === text ? 0 : 1;
  return list
    .filter(
      (row) =>
        matches(row, filter, date) &&
        (!text ||
          row.title.toLowerCase().includes(text) ||
          row.description.toLowerCase().includes(text)),
    )
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        a.state.localeCompare(b.state) ||
        (a.state === 'closed'
          ? b.updated.localeCompare(a.updated)
          : (a.due || '9999-12-31').localeCompare(b.due || '9999-12-31')) ||
        a.title.localeCompare(b.title) ||
        a.id - b.id,
    );
}
export function schedule(row: Milestone) {
  const formatter = new Intl.DateTimeFormat(getLocale(), {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const format = (iso: string) =>
    formatter.format(new Date(`${iso}T00:00:00Z`));
  if (row.start && row.due) return `${format(row.start)} – ${format(row.due)}`;
  if (row.start) return t('milestones.startsOn', { date: format(row.start) });
  if (row.due) return t('milestones.dueOn', { date: format(row.due) });
  return t('milestones.noDates');
}
