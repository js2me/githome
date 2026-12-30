import { getLocale, type MessageKey } from '@/shared/lib/i18n';
import { type CopyRow, canPull, trackingRemote } from './overview';

export const filters = ['all', 'incoming', 'changes', 'attention'] as const;
export type GitFilter = (typeof filters)[number];
export type SortColumn =
  | 'name'
  | 'branch'
  | 'behind'
  | 'ahead'
  | 'status'
  | 'latest';
export type SortOrder = { column: SortColumn; descending: boolean };

export const filterLabels = {
  all: 'sync.all',
  incoming: 'sync.incoming',
  changes: 'sync.changes',
  attention: 'sync.attention',
} satisfies Record<GitFilter, MessageKey>;

export const columns = {
  name: 'sync.repository',
  branch: 'files.branch',
  behind: 'sync.incoming',
  ahead: 'sync.outgoing',
  status: 'sync.state',
  latest: 'sync.latest',
} satisfies Record<SortColumn, MessageKey>;

export function copyName(path: string) {
  const full = path.replace(/[\\/]+$/, '');
  const index = Math.max(full.lastIndexOf('/'), full.lastIndexOf('\\'));
  return {
    name: full.slice(index + 1) || path,
    parent: full.slice(0, index + 1),
  };
}

export function commitParts(text: string) {
  const parts =
    /^([a-f0-9]{3,64}) (?:([0-9]{4}-[0-9]{2}-[0-9]{2}) )?(.*)$/i.exec(text);
  return { sha: parts?.[1], date: parts?.[2], subject: parts?.[3] ?? text };
}

export function canFetch(row: CopyRow) {
  const checkout = row.snapshot?.checkout;
  return Boolean(checkout?.branch && checkout.head && trackingRemote(checkout));
}

export function knownDefaults(row: CopyRow) {
  return Boolean(
    row.sourceProjectId &&
      typeof row.defaultBranch === 'string' &&
      row.defaultBranch.trim() &&
      (row.sourceProjectId === row.entry.projectId ||
        (typeof row.projectDefaultBranch === 'string' &&
          row.projectDefaultBranch.trim())),
  );
}

export function canDeleteBranch(
  row: CopyRow,
  branch: { name: string; merged: boolean; inUse?: boolean },
) {
  const current = row.snapshot?.checkout.branch;
  return Boolean(
    canFetch(row) &&
      row.fetched &&
      !row.error &&
      knownDefaults(row) &&
      branch.merged &&
      !branch.inUse &&
      current !== branch.name &&
      row.defaultBranch !== branch.name &&
      row.projectDefaultBranch !== branch.name,
  );
}

export function stateOf(row: CopyRow) {
  const { snapshot, error } = row;
  if (error) return 'error';
  if (!snapshot) return 'reading';
  if (!snapshot.checkout.head) return 'empty';
  if (!snapshot.checkout.branch) return 'detached';
  if (snapshot.checkout.tracking && !trackingRemote(snapshot.checkout))
    return 'missingRemote';
  if (snapshot.upstream?.ahead && snapshot.upstream.behind) return 'diverged';
  if (snapshot.dirty) return 'changes';
  if (!snapshot.checkout.tracking) return 'untracked';
  if (!snapshot.upstream) return 'unknown';
  if (canPull(row)) return 'ready';
  return 'clean';
}

export const stateLabels = {
  error: 'sync.error',
  reading: 'common.loading',
  empty: 'localCopies.noCommits',
  detached: 'sync.detached',
  diverged: 'sync.diverged',
  changes: 'sync.changes',
  untracked: 'sync.untracked',
  missingRemote: 'sync.missingRemote',
  unknown: 'sync.unknown',
  ready: 'sync.ready',
  clean: 'sync.clean',
} satisfies Record<ReturnType<typeof stateOf>, MessageKey>;

export function matchesFilter(row: CopyRow, filter: GitFilter) {
  const { snapshot, error } = row;
  switch (filter) {
    case 'all':
      return true;
    case 'incoming':
      return Boolean(snapshot?.upstream?.behind);
    case 'changes':
      return Boolean(snapshot?.dirty);
    case 'attention':
      return Boolean(
        error ||
          (snapshot &&
            (!canFetch(row) ||
              !snapshot.upstream ||
              (snapshot.upstream.ahead && snapshot.upstream.behind))),
      );
  }
}

export function matchesQuery(row: CopyRow, query: string) {
  if (!query) return true;
  const { entry, snapshot } = row;
  return [
    entry.path,
    snapshot?.checkout.branch,
    snapshot?.checkout.head,
    snapshot?.checkout.tracking?.branch,
    snapshot?.latest,
    ...(snapshot?.upstream?.incoming ?? []),
  ].some((s) => s?.toLowerCase().includes(query));
}

function sortValue(row: CopyRow, column: SortColumn) {
  const { snapshot, entry } = row;
  switch (column) {
    case 'name':
      return copyName(entry.path).name;
    case 'branch':
      return snapshot?.checkout.branch;
    case 'status':
      return Object.keys(stateLabels).indexOf(stateOf(row));
    case 'latest':
      return snapshot?.latest && commitParts(snapshot.latest).date;
    case 'behind':
    case 'ahead':
      return snapshot?.upstream?.[column];
  }
}

export function sortRows(rows: CopyRow[], sort: SortOrder) {
  const { column, descending } = sort;
  const compare = new Intl.Collator(getLocale(), {
    numeric: true,
    sensitivity: 'base',
  }).compare;
  return [...rows].sort((a, b) => {
    const left = sortValue(a, column);
    const right = sortValue(b, column);
    if (left == null || right == null)
      return Number(left == null) - Number(right == null);
    const cmp =
      typeof left === 'number' && typeof right === 'number'
        ? left - right
        : compare(String(left), String(right));
    return descending ? -cmp : cmp;
  });
}

export function timeLabel(iso: string) {
  return new Date(iso).toLocaleTimeString(getLocale(), {
    hour: '2-digit',
    minute: '2-digit',
  });
}
