import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { gitlabPost } from '../../../client';
import type { GitLabProjectDC } from '../../../data-contracts';
import { isReviewHead } from '../versions/review-head';

export const approveMergeRequest = async (
  connection: GitLabConnection,
  project: GitLabProjectDC,
  mergeRequestIid: number,
  options: { sha: string; signal?: AbortSignal },
): Promise<void> => {
  // GitLab treats an omitted SHA as approval of whatever commit is current.
  if (!isReviewHead(options?.sha))
    throw new LocalizedError('review.latestVersionRequired');

  await gitlabPost(
    connection,
    `/projects/${project.id}/merge_requests/${mergeRequestIid}/approve`,
    { sha: options.sha },
    options.signal,
  );
};
