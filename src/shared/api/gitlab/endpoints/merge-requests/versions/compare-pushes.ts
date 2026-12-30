import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { GitLabApiError } from '../../../client';
import { getRepositoryComparison } from '../../repository/compare/get-comparison';

export interface PushComparison {
  sourceProjectId: number;
  from: string;
  to: string;
  fromId: number;
  toId: number;
}

// A fork's commits normally live in the source repository. After a force push,
// GitLab may retain a previous tip only under the target project's MR refs.
export async function readPushRepository<T>(
  source: number,
  target: number,
  read: (projectId: number) => Promise<T>,
) {
  try {
    return await read(source);
  } catch (error) {
    if (
      source === target ||
      !(error instanceof GitLabApiError) ||
      ![403, 404].includes(error.status)
    )
      throw error;
    return read(target);
  }
}

export async function comparePushes(
  connection: GitLabConnection,
  targetProjectId: number,
  { from, to, sourceProjectId }: PushComparison,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  if (from === to) return [];
  const result = await readPushRepository(
    sourceProjectId,
    targetProjectId,
    (id) =>
      getRepositoryComparison(
        connection,
        id,
        { from, to, straight: true },
        signal,
      ),
  );
  signal.throwIfAborted();
  if (result.compare_timeout)
    throw new LocalizedError('review.theGitlabComparisonTimedOut');
  if (
    !Array.isArray(result.diffs) ||
    result.compare_same_ref ||
    result.commit?.id !== to ||
    result.diffs.some(
      (file) =>
        !file?.old_path ||
        !file.new_path ||
        typeof file.old_path !== 'string' ||
        typeof file.new_path !== 'string' ||
        (typeof file.diff !== 'string' &&
          !(file.diff == null && (file.collapsed || file.too_large))),
    )
  )
    throw new LocalizedError('review.gitlabDidNotReturnDiffsForThis');
  return result.diffs.map((file) => ({ ...file, diff: file.diff ?? '' }));
}
