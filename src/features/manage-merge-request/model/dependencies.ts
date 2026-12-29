import { resolveMergeRequestLink } from '@/features/merge-requests/model/merge-request-link';
import { GitLabApiError } from '@/shared/api/gitlab/client';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';
import { getMergeRequestDetail } from '@/shared/api/gitlab/endpoints/merge-requests/get-merge-request-detail';
import { addDependency } from '@/shared/api/gitlab/endpoints/merge-requests/management/dependencies';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { t } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';

export const dependencyError = (error: unknown) => {
  if (error instanceof GitLabApiError && [403, 404, 405].includes(error.status))
    return t('mrManage.unavailable');
  return error instanceof Error
    ? error.message
    : t('common.couldNotCompleteTheAction');
};

export async function linkRequest(
  connection: GitLabConnection,
  projectId: number,
  request: GitLabMergeRequestDC,
  reference: string,
  blocksOther: boolean,
  signal: AbortSignal,
) {
  const local = /^!?(\d+)$/.exec(reference);
  const input = local
    ? { projectPath: projectId, iid: Number(local[1]) }
    : resolveMergeRequestLink(reference, [connection], connection.id);
  if (!Number.isSafeInteger(input.iid) || input.iid < 1)
    throw new LocalizedError('review.pasteAGitlabMergeRequestLink');
  const other = await getMergeRequestDetail(
    connection,
    input.projectPath,
    input.iid,
    signal,
  );
  signal.throwIfAborted();
  if (
    !other.project_id ||
    !other.id ||
    other.iid !== input.iid ||
    request.id === other.id
  )
    throw new LocalizedError('mrManage.different');
  // The POST path identifies the blocked MR. The body takes the blocker's global ID.
  const target = blocksOther
    ? { projectId: other.project_id, iid: other.iid, blockingId: request.id }
    : { projectId, iid: request.iid, blockingId: other.id };
  await addDependency(
    connection,
    target.projectId,
    target.iid,
    target.blockingId,
  );
  return target;
}
