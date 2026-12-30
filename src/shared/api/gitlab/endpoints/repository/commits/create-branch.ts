import { isFullCommitSha } from '@/shared/lib/gitlab/commit-sha';
import { validBranchRuleName } from '@/shared/lib/gitlab/protection/patterns';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isOnline } from '@/shared/lib/query/connectivity';
import type { RepositoryBranch } from '@/shared/lib/repository-files/contracts';
import { fetchGitlabJson, GitLabApiError, gitlabPost } from '../../../client';
import { getProject } from '../../projects/get-project';
import { checkBranch } from '../../protection/rules';
import { repositoryAccess } from './access';
import type { CommitTarget } from './apply';

export function validNewBranchName(name: string) {
  return (
    !name.includes('*') &&
    !/^[a-f\d]{40}$/i.test(name) &&
    validBranchRuleName(name)
  );
}
function ensureOnline(signal: AbortSignal) {
  signal.throwIfAborted();
  if (!isOnline()) throw new LocalizedError('connection.offline');
}
async function ensureFree(
  target: CommitTarget,
  branch: string,
  signal: AbortSignal,
) {
  try {
    const existing = await checkBranch(target, branch, signal);
    if (existing?.name === branch)
      throw new LocalizedError('files.branchExists');
    throw new LocalizedError('commits.invalidTarget');
  } catch (error) {
    if (!(error instanceof GitLabApiError && error.status === 404)) throw error;
  }
}
export async function createBranchFromCommit(
  target: CommitTarget,
  branch: string,
  signal: AbortSignal,
) {
  const { connection, projectId, sha } = target;
  ensureOnline(signal);
  if (!validNewBranchName(branch))
    throw new LocalizedError('commits.badBranch');
  if (
    !isFullCommitSha(sha) ||
    !Number.isSafeInteger(projectId) ||
    projectId < 1
  )
    throw new LocalizedError('commits.invalidTarget');
  const path = `/projects/${projectId}/repository`;
  const project = await getProject(connection, projectId, signal, 'no-store');
  if (project.id !== projectId || !repositoryAccess(project, []).write)
    throw new LocalizedError('files.readOnly');
  ensureOnline(signal);
  const [commit] = await Promise.all([
    fetchGitlabJson<{ id: string }>(connection, `${path}/commits/${sha}`, {
      query: { stats: false },
      signal,
      cache: 'no-store',
    }),
    ensureFree(target, branch, signal),
  ]);
  if (commit?.id !== sha) throw new LocalizedError('commits.invalidTarget');
  ensureOnline(signal);
  let created: RepositoryBranch;
  try {
    created = await gitlabPost<RepositoryBranch>(
      connection,
      `${path}/branches`,
      { branch, ref: sha },
      signal,
    );
  } catch (error) {
    if (error instanceof GitLabApiError) {
      if (error.status === 403) throw new LocalizedError('files.readOnly');
      if (error.status === 409) throw new LocalizedError('files.branchExists');
      if (error.status < 500) throw error;
    }
    throw new LocalizedError('commits.branchUncertain');
  }
  // Never navigate to a server-supplied ref unless the name and SHA agree.
  if (created?.name !== branch || created.commit?.id !== sha)
    throw new LocalizedError('commits.branchUncertain');
  return created;
}
