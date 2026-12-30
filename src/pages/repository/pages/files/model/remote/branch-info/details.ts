import { getProject } from '@/shared/api/gitlab/endpoints/projects/get-project';
import {
  checkBranch,
  listRules,
  type Rule,
} from '@/shared/api/gitlab/endpoints/protection/rules';
import { isFullCommitSha } from '@/shared/lib/gitlab/commit-sha';
import { matchesRefPattern } from '@/shared/lib/gitlab/ref-pattern';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { RepositoryBranch } from '@/shared/lib/repository-files/contracts';
import type { RemoteRepository } from '../repository';
import { branchDivergence, type Divergence } from './divergence';

type BranchStatus = RepositoryBranch & {
  developers_can_push?: boolean;
  developers_can_merge?: boolean;
};
export interface BranchInfo {
  branch: BranchStatus;
  sha: string;
  base?: string;
  divergence?: Divergence;
  rules?: Rule[];
}
async function freshBranch(api: RemoteRepository, name: string) {
  if (!name || name === '.' || name === '..')
    throw new LocalizedError('files.couldNotLoadBranches');
  const branch = await checkBranch(api, name, api.signal);
  const sha = branch.commit?.id;
  if (
    branch.name !== name ||
    typeof branch.protected !== 'boolean' ||
    typeof branch.default !== 'boolean' ||
    !sha ||
    !isFullCommitSha(sha)
  )
    throw new LocalizedError('protection.changed');
  return { branch, sha };
}
async function compareDefault(
  api: RemoteRepository,
  base: string,
  sha: string,
) {
  const from = await freshBranch(api, base);
  if (!from.branch.default) throw new LocalizedError('protection.changed');
  return branchDivergence(api, from.sha, sha);
}
async function protections(api: RemoteRepository, name: string) {
  const rules = await listRules(api, api.signal);
  const matched = rules.filter((rule) => matchesRefPattern(name, rule.name));
  if (
    !matched.length ||
    matched.some(
      (rule) =>
        !Array.isArray(rule.merge_access_levels) ||
        !Array.isArray(rule.push_access_levels),
    )
  )
    return;
  return matched;
}
export async function inspectBranch(
  api: RemoteRepository,
  name: string,
): Promise<BranchInfo> {
  const [project, { branch, sha }] = await Promise.all([
    getProject(api.connection, api.projectId, api.signal, 'no-store'),
    freshBranch(api, name),
  ]);
  api.signal.throwIfAborted();
  if (
    project.id !== api.projectId ||
    !!branch.default !== (name === project.default_branch)
  )
    throw new LocalizedError('protection.changed');
  const base = project.default_branch || undefined;
  // Rule visibility and repository comparison permissions are independent.
  const [divergence, rules] = await Promise.all([
    base && base !== name
      ? compareDefault(api, base, sha).catch(() => undefined)
      : undefined,
    branch.protected
      ? protections(api, name).catch(() => undefined)
      : undefined,
  ]);
  api.signal.throwIfAborted();
  return { branch, sha, base, divergence, rules };
}
