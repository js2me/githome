import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { gitlabGraphql } from '../../../client';
import type { GitLabProjectDC } from '../../../data-contracts';
import { ensureCurrentUserReviewer } from '../reviewers/ensure-current-user-reviewer';
import { reviewSupport } from '../versions/review-support';
import { getMergeRequestApprovals } from './get-merge-request-approvals';

export const requestMergeRequestChanges = async (
  connection: GitLabConnection,
  project: GitLabProjectDC,
  mergeRequestIid: number,
  signal?: AbortSignal,
  beforeWrite?: () => Promise<void>,
  wasApproved = false,
): Promise<void> => {
  const support = await reviewSupport(connection, signal);
  // A change request can revoke an earlier approval. Do not silently
  // replace an approval made in a different client after the UI loaded.
  const check = async () => {
    signal?.throwIfAborted();
    const rights = await getMergeRequestApprovals(
      connection,
      project,
      mergeRequestIid,
      signal,
      'no-store',
    );
    if (
      wasApproved
        ? rights.user_has_approved !== true
        : rights.user_can_approve !== true || rights.user_has_approved
    )
      throw new LocalizedError('review.reviewRightsChanged');
    await beforeWrite?.();
    signal?.throwIfAborted();
  };
  // Older GitLab releases require a reviewer before the mutation. Newer
  // ones perform the assignment themselves after validating permissions.
  if (support === 'legacy')
    await ensureCurrentUserReviewer(
      connection,
      project.path_with_namespace,
      mergeRequestIid,
      signal,
      check,
    );

  await check();
  const result = await gitlabGraphql<{
    mergeRequestRequestChanges: {
      errors: string[];
    };
  }>(
    connection,
    `
      mutation RequestChanges($projectPath: ID!, $iid: String!) {
        mergeRequestRequestChanges(input: { projectPath: $projectPath, iid: $iid }) {
          errors
        }
      }
    `,
    {
      projectPath: project.path_with_namespace,
      iid: String(mergeRequestIid),
    },
    signal,
  );

  const errors = result.mergeRequestRequestChanges.errors;
  if (errors.length > 0) {
    throw new Error(errors.join('; '));
  }
};
