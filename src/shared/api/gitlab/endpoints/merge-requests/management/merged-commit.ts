import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { gitlabPost } from '../../../client';
import type { GitLabMergeRequestDC } from '../../../data-contracts';

export function mergedCommit(mr: GitLabMergeRequestDC) {
  return mr.state === 'merged'
    ? mr.squash_commit_sha || mr.merge_commit_sha
    : null;
}
export async function applyMergedCommit(
  connection: GitLabConnection,
  projectId: number,
  mr: GitLabMergeRequestDC,
  action: 'revert' | 'cherry_pick',
  branch: string,
  message?: string,
) {
  const sha = mergedCommit(mr);
  if (!sha || !branch.trim() || !/^[a-f\d]{40,64}$/i.test(sha))
    throw new LocalizedError('mrManage.required');
  return gitlabPost<{ id: string }>(
    connection,
    `/projects/${projectId}/repository/commits/${sha}/${action}`,
    {
      branch: branch.trim(),
      message: action === 'cherry_pick' ? message || undefined : undefined,
    },
  );
}
