import type { GitLabBranchDC } from '@/shared/api/gitlab/data-contracts';

type Branch = Pick<GitLabBranchDC, 'default' | 'name' | 'protected'>;

const priority = (branch: Branch) =>
  branch.default || branch.protected ? 1 : 0;

export const rankBranchSuggestions = (branches: readonly Branch[]) =>
  branches
    .toSorted(
      (left, right) =>
        priority(right) - priority(left) ||
        left.name.length - right.name.length ||
        left.name.localeCompare(right.name),
    )
    .slice(0, 10);
