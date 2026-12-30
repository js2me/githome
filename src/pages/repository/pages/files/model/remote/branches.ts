import { actionBound, observable } from '@xmob/core';
import type { RepositoryBranch } from '@/shared/lib/repository-files/contracts';

export type BranchFilter = 'all' | 'protected' | 'merged';
export function matchingBranches(
  branches: readonly RepositoryBranch[],
  search: string,
  filter: BranchFilter = 'all',
) {
  const term = search.trim().toLowerCase();
  return branches.filter(
    (branch) =>
      (filter === 'all' || branch[filter]) &&
      branch.name.toLowerCase().includes(term),
  );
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
