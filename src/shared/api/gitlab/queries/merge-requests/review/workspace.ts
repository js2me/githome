import { keepPreviousData } from '@tanstack/query-core';
import { createQuery, queryClient } from 'mobx-tanstack-query/preset';
import type {
  GitLabMergeRequestApprovalSummary,
  GitLabMergeRequestDiscussionSummary,
} from '@/shared/api/gitlab/data-contracts';
import { getMergeRequestApprovalSummaries } from '@/shared/api/gitlab/endpoints/merge-requests/approvals/get-merge-request-approval-summaries';
import { getWorkspaceMergeRequestSummaries } from '@/shared/api/gitlab/endpoints/merge-requests/discussions/queries/get-merge-request-discussion-summaries';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { gitlabConnectionKey } from '../../core/keys';
import { mergeRequestDetailKey } from '../detail-key';

export interface WorkspaceReviewGroup {
  connection: GitLabConnection;
  project: { id: number; path_with_namespace?: string };
  iids: number[];
}

export interface WorkspaceReview {
  approval?: GitLabMergeRequestApprovalSummary;
  discussions?: GitLabMergeRequestDiscussionSummary;
}

type Summaries = Awaited<ReturnType<typeof getWorkspaceMergeRequestSummaries>>;
type Approvals = Awaited<ReturnType<typeof getMergeRequestApprovalSummaries>>;

// One observer pair per project. A slow approval or another account must not
// block colors and discussion counts from a completed GitLab response.
export function createGitlabWorkspaceReviewQuery(
  scope: string,
  getGroup: () => WorkspaceReviewGroup,
  isOpen: () => boolean,
) {
  const options = (
    kind: string,
    { connection, project, iids }: WorkspaceReviewGroup,
  ) => ({
    queryKey: [
      'workspace-review',
      ...gitlabConnectionKey(connection),
      project,
      kind,
      iids,
    ],
    enabled: isOpen(),
    placeholderData: keepPreviousData,
    staleTime: 0,
    retry: false,
    refetchInterval: 60_000,
  });
  const summaries = createQuery<Summaries>(queryClient, () => {
    const group = getGroup();
    const config = options('summaries', group);
    return {
      ...config,
      queryFn: async ({ signal }) => {
        const { connection, project, iids } = group;
        const startedAt = Date.now();
        const data = await getWorkspaceMergeRequestSummaries(
          connection,
          project,
          iids,
          signal,
        );
        // A newer detail response or local change takes precedence over an
        // older batch that was still in flight.
        for (const iid of iids) {
          const detail = queryClient.getQueryState(
            mergeRequestDetailKey(connection, project.id, iid),
          );
          if (detail && detail.dataUpdatedAt > startedAt)
            delete data.statuses[iid];
        }
        const previous = queryClient.getQueryData<Summaries>(config.queryKey);
        return {
          statuses: data.statuses,
          discussions: { ...previous?.discussions, ...data.discussions },
        };
      },
    };
  });
  const approvals = createQuery<Approvals>(queryClient, () => {
    const group = getGroup();
    const config = options('approvals', group);
    return {
      ...config,
      queryFn: async ({ signal }) => {
        const { connection, project, iids } = group;
        const data = await getMergeRequestApprovalSummaries(
          connection,
          project,
          iids,
          signal,
        );
        return {
          ...queryClient.getQueryData<Approvals>(config.queryKey),
          ...data,
        };
      },
    };
  });

  return {
    scope,
    onStatuses(update: (statuses: Summaries['statuses']) => void) {
      summaries.onDone(({ statuses }) => {
        if (
          summaries.result.isFetchedAfterMount &&
          !summaries.isPlaceholderData
        )
          update(statuses);
      });
    },
    reviewFor(iid: number): WorkspaceReview {
      return {
        discussions: summaries.data?.discussions[iid],
        approval: approvals.data?.[iid],
      };
    },
    destroy() {
      summaries.destroy();
      approvals.destroy();
    },
  };
}
