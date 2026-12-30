import { isFullCommitSha } from '@/shared/lib/gitlab/commit-sha';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isOnline } from '@/shared/lib/query/connectivity';
import { fetchGitlabJson, GitLabApiError, gitlabPost } from '../../../client';
import type { GitLabProjectDC } from '../../../data-contracts';
import { gitlabConnectionKey } from '../../../queries/core/keys';
import { serverVersion } from '../../administration/version';
import { checkBranch } from '../../protection/rules';
import { repositoryAccess } from './access';

export type CommitAction = 'revert' | 'cherry_pick';
export interface CommitTarget {
  connection: GitLabConnection;
  projectId: number;
  sha: string;
}
export interface CommitIntent {
  action: CommitAction;
  branch: string;
  message?: string;
}

export const commitTargetKey = ({ connection, projectId, sha }: CommitTarget) =>
  JSON.stringify([gitlabConnectionKey(connection), projectId, sha]);

export interface CommitPlan {
  target: string;
  intent: CommitIntent;
  head: string;
  protected: boolean;
  default: boolean;
  dryRun: boolean;
}

function assertAvailable(signal: AbortSignal) {
  signal.throwIfAborted();
  if (!isOnline()) throw new LocalizedError('connection.offline');
}

async function readTarget(
  target: CommitTarget,
  intent: CommitIntent,
  signal: AbortSignal,
) {
  assertAvailable(signal);
  const { branch, action } = intent;
  if (
    !isFullCommitSha(target.sha) ||
    !Number.isSafeInteger(target.projectId) ||
    target.projectId < 1 ||
    !['revert', 'cherry_pick'].includes(action) ||
    !branch ||
    branch !== branch.trim() ||
    branch === '.' ||
    branch === '..' ||
    branch.startsWith('-')
  )
    throw new LocalizedError('commits.invalidTarget');
  const [project, current] = await Promise.all([
    fetchGitlabJson<GitLabProjectDC>(
      target.connection,
      `/projects/${target.projectId}`,
      {
        signal,
        cache: 'no-store',
      },
    ),
    checkBranch(target, branch, signal),
  ]);
  assertAvailable(signal);
  if (
    project.id !== target.projectId ||
    current.name !== branch ||
    !current.commit?.id ||
    !isFullCommitSha(current.commit.id)
  )
    throw new LocalizedError('commits.invalidTarget');
  if (current.can_push !== true || !repositoryAccess(project, [current]).write)
    throw new LocalizedError('commits.noPermission');
  return {
    head: current.commit.id,
    protected: current.protected,
    default: current.default,
  };
}

async function request(
  target: CommitTarget,
  intent: CommitIntent,
  signal: AbortSignal,
  dryRun: boolean,
) {
  assertAvailable(signal);
  const { action, branch, message } = intent;
  try {
    return await gitlabPost<{ dry_run?: string; id?: string }>(
      target.connection,
      `/projects/${target.projectId}/repository/commits/${target.sha}/${action}`,
      {
        branch,
        dry_run: dryRun || undefined,
        message:
          action === 'cherry_pick' && message?.trim() ? message : undefined,
      },
      signal,
    );
  } catch (error) {
    if (error instanceof GitLabApiError) {
      if (error.status === 403)
        throw new LocalizedError('commits.noPermission');
      if (error.status === 400) {
        if (/"error_code"\s*:\s*"conflict"/.test(error.message))
          throw new LocalizedError('commits.conflict');
        if (/"error_code"\s*:\s*"empty"/.test(error.message))
          throw new LocalizedError('commits.empty');
      }
    }
    if (!dryRun && (!(error instanceof GitLabApiError) || error.status >= 500))
      throw new LocalizedError('commits.uncertain');
    throw error;
  }
}

export async function checkCommit(
  target: CommitTarget,
  input: CommitIntent,
  signal: AbortSignal,
): Promise<CommitPlan> {
  assertAvailable(signal);
  const intent = { ...input };
  const [state, version] = await Promise.all([
    readTarget(target, intent, signal),
    serverVersion(target.connection, signal),
  ]);
  assertAvailable(signal);
  // Older instances ignore unknown parameters and could create a real commit.
  const dryRun = !!version?.atLeast(13, 3);
  if (
    intent.action === 'cherry_pick' &&
    intent.message?.trim() &&
    !version?.atLeast(14, 0)
  )
    throw new LocalizedError('commits.customMessageUnavailable');
  if (dryRun) {
    const result = await request(target, intent, signal, true);
    if (result?.id || result?.dry_run !== 'success')
      throw new LocalizedError(
        result?.id ? 'commits.uncertain' : 'commits.checkFailed',
      );
  }
  return { target: commitTargetKey(target), intent, ...state, dryRun };
}

export async function applyCommit(
  target: CommitTarget,
  plan: CommitPlan,
  signal: AbortSignal,
) {
  if (commitTargetKey(target) !== plan.target)
    throw new LocalizedError('commits.changed');
  const current = await readTarget(target, plan.intent, signal);
  if (
    current.head !== plan.head ||
    current.protected !== plan.protected ||
    current.default !== plan.default
  )
    throw new LocalizedError('commits.changed');
  const result = await request(target, plan.intent, signal, false);
  if (!result?.id || !isFullCommitSha(result.id) || result.dry_run)
    throw new LocalizedError('commits.uncertain');
  return result.id;
}
