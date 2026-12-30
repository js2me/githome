import { LocalizedError } from '@/shared/lib/i18n/localized-error';

export interface CommitFilters {
  ref: string;
  path: string;
  author?: string;
  since?: string;
  until?: string;
  follow?: boolean;
  firstParent?: boolean;
}

function boundary(day: string | undefined, end = false) {
  if (!day) return;
  const time = new Date(`${day}T00:00:00`);
  if (
    !/^\d{4}-\d\d-\d\d$/.test(day) ||
    !Number.isFinite(time.getTime()) ||
    time.getDate() !== Number(day.slice(-2))
  )
    throw new LocalizedError('commits.invalidDates');
  // The date picker shows calendar dates in the user's time zone, including DST.
  if (end) time.setHours(23, 59, 59, 999);
  return time.toISOString();
}

export function historyQuery(filter: CommitFilters) {
  const ref = filter.ref.trim();
  if (!ref || ref === '.' || ref === '..' || ref.startsWith('-'))
    throw new LocalizedError('commits.invalidRef');
  if (filter.since && filter.until && filter.since > filter.until)
    throw new LocalizedError('commits.invalidDates');
  return {
    ref_name: ref,
    path: filter.path || undefined,
    author: filter.author?.trim() || undefined,
    since: boundary(filter.since),
    until: boundary(filter.until, true),
    first_parent: filter.firstParent || undefined,
    follow: filter.path ? (filter.follow ?? true) : undefined,
  };
}

// Preserve the filters on Back without putting the author's email into the URL.
type HistoryScope = { history: { location: { key: string } } };
const previous = new WeakMap<
  HistoryScope,
  { key: string; filter: CommitFilters }
>();
export function rememberFilters(
  workspace: HistoryScope,
  filter: CommitFilters,
) {
  previous.set(workspace, { key: workspace.history.location.key, filter });
}
export function previousFilters(workspace: HistoryScope) {
  const entry = previous.get(workspace);
  if (entry?.key !== workspace.history.location.key) return;
  previous.delete(workspace);
  return entry.filter;
}
