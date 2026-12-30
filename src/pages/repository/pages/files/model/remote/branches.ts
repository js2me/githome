import { actionBound, observable } from '@xmob/core';
import type { RepositoryBranch } from '@/shared/lib/repository-files/contracts';

export type BranchFilter = 'all' | 'protected' | 'merged' | 'active' | 'stale';

// GitLab uses three calendar months. Clamp to the end of the shorter
// month (e.g. May 31 -> February 28), instead of rolling into March.
function activityCutoff(now: Date) {
  const date = new Date(now);
  const day = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth() - 2, 0);
  date.setUTCDate(Math.min(day, date.getUTCDate()));
  return date.getTime();
}

export function matchingBranches(
  branches: readonly RepositoryBranch[],
  search: string,
  filter: BranchFilter = 'all',
  now = new Date(),
) {
  const term = search.trim().toLowerCase();
  const cutoff = activityCutoff(now);
  return branches.filter((branch) => {
    if (!branch.name.toLowerCase().includes(term)) return false;
    if (filter !== 'active' && filter !== 'stale')
      return filter === 'all' || branch[filter];
    const time = Date.parse(branch.commit?.committed_date ?? '');
    return filter === 'active' ? time >= cutoff : time < cutoff;
  });
}

export function preferredBranchIndex(
  rows: readonly RepositoryBranch[],
  search: string,
) {
  const name = search.trim();
  const exact = rows.findIndex((branch) => branch.name === name);
  if (exact !== -1) return exact;
  const folded = name.toLowerCase();
  return Math.max(
    0,
    rows.findIndex((branch) => branch.name.toLowerCase() === folded),
  );
}

export class BranchBrowser {
  @observable accessor search = '';
  @observable accessor filter: BranchFilter = 'all';
  @observable accessor recent = true;
  @observable accessor expanded: string | null = null;
  scroll = 0;
  @actionBound setSearch(search: string) {
    this.search = search;
    this.expanded = null;
  }
  @actionBound setFilter(filter: BranchFilter) {
    this.filter = filter;
    this.expanded = null;
  }
  @actionBound setRecent(recent: boolean) {
    this.recent = recent;
  }
  @actionBound toggle(name: string) {
    this.expanded = this.expanded === name ? null : name;
  }
  list(branches: readonly RepositoryBranch[]) {
    const rows = matchingBranches(branches, this.search, this.filter);
    if (this.recent)
      return rows.sort(
        (a, b) =>
          (Date.parse(b.commit?.committed_date ?? '') || 0) -
          (Date.parse(a.commit?.committed_date ?? '') || 0),
      );
    return rows.sort((a, b) => a.name.localeCompare(b.name));
  }
}
