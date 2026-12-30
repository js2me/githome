import type { GitSnapshot } from '@/shared/lib/local-copies/sync';
import { canDeleteBranch } from '../list';
import { type CopyRow, sameEntry } from '../overview';

type Branch = GitSnapshot['branches'][number];
export type Candidate = { key: string; branch: Branch };
export type Group = { row: CopyRow; items: Candidate[] };
const fullSha = /^(?:[a-f\d]{40}|[a-f\d]{64})$/;

// A batch is intentionally limited to the checked, up-to-date default
// branch. A manual deletion from a different branch remains a separate action.
export function syncedDefault(row: CopyRow) {
  const state = row.snapshot;
  const checkout = state?.checkout;
  const upstream = state?.upstream;
  return !!(
    checkout?.head &&
    fullSha.test(checkout.head) &&
    !state?.dirty &&
    row.fetched &&
    !row.error &&
    sameEntry(checkout.entry, row.entry) &&
    checkout.branch &&
    checkout.branch === row.defaultBranch &&
    checkout.tracking?.branch === checkout.branch &&
    upstream?.sha === checkout.head &&
    upstream.behind === 0 &&
    upstream.ahead === 0
  );
}

export function mergedBranches(rows: readonly CopyRow[]): Group[] {
  const result: Group[] = [];
  for (const row of rows) {
    if (!syncedDefault(row)) continue;
    const items: Candidate[] = [];
    for (const branch of row.snapshot!.branches) {
      if (
        !branch.name ||
        branch.name.startsWith('-') ||
        !fullSha.test(branch.sha) ||
        !canDeleteBranch(row, branch)
      )
        continue;
      items.push({
        branch,
        key: JSON.stringify([row.entry.id, branch.name, branch.sha]),
      });
    }
    if (items.length) result.push({ row, items });
  }
  return result;
}

export function filterBranches(
  groups: Group[],
  test: (item: Candidate, row: CopyRow) => boolean,
) {
  return groups
    .map(({ row, items }) => ({
      row,
      items: items.filter((item) => test(item, row)),
    }))
    .filter((group) => group.items.length > 0);
}

export function branchTotal(groups: Group[]) {
  return groups.reduce((total, group) => total + group.items.length, 0);
}
