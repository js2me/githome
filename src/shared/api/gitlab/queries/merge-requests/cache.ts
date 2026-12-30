import type { InfiniteData } from '@tanstack/query-core';
import { queryClient } from 'mobx-tanstack-query/preset';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { FetchPageResult } from '@/shared/lib/query/create-infinite-fetch-query';
import type {
  GitLabDiscussionDC,
  GitLabMergeRequestDC,
} from '../../data-contracts';
import { gitlabRestResourceKey } from '../core/keys';
import { refreshAfterWrite } from '../core/refresh-after-write';
import { mergeRequestDetailKey } from './detail-key';

export const invalidateProjectMergeRequests = (
  connection: GitLabConnection,
  projectId: number,
) =>
  queryClient.invalidateQueries({
    queryKey: gitlabRestResourceKey(
      connection,
      `/projects/${projectId}/merge_requests`,
    ),
  });

export const seedMergeRequestDetail = (
  connection: GitLabConnection,
  projectId: number,
  request: GitLabMergeRequestDC,
) =>
  queryClient.setQueryData(
    mergeRequestDetailKey(connection, projectId, request.iid),
    request,
  );

export const patchMergeRequestDetail = (
  connection: GitLabConnection,
  projectId: number,
  iid: number,
  updated: Partial<GitLabMergeRequestDC>,
  refetch: boolean,
) => {
  const key = mergeRequestDetailKey(connection, projectId, iid);
  queryClient.setQueryData<GitLabMergeRequestDC>(key, (current) =>
    current ? { ...current, ...updated } : undefined,
  );
  if (refetch)
    void queryClient.invalidateQueries({ queryKey: key, exact: true });
};

export const invalidateMergeRequestLists = (
  connection: GitLabConnection,
  projectId: number,
) => {
  for (const path of [
    `/projects/${projectId}/merge_requests`,
    '/merge_requests',
  ])
    refreshAfterWrite({
      queryKey: gitlabRestResourceKey(connection, path),
    });
};

export const updateMergeRequestDetailCache = (
  connection: GitLabConnection,
  projectId: number,
  iid: number,
  updated: Partial<GitLabMergeRequestDC>,
  refetch: boolean,
) => {
  patchMergeRequestDetail(connection, projectId, iid, updated, refetch);
  void invalidateProjectMergeRequests(connection, projectId);
};

export const cacheMergeRequestDiscussion = (
  connection: GitLabConnection,
  projectId: number,
  iid: number,
  discussion: GitLabDiscussionDC,
) => {
  const queryKey = gitlabRestResourceKey(
    connection,
    `/projects/${projectId}/merge_requests/${iid}/discussions`,
  );
  queryClient.setQueriesData<InfiniteData<FetchPageResult<GitLabDiscussionDC>>>(
    { queryKey },
    (current) => {
      const first = current?.pages[0];
      if (
        !current ||
        !first ||
        current.pages.some(({ items }) =>
          items.some(({ id }) => id === discussion.id),
        )
      )
        return current;
      return {
        ...current,
        pages: [
          { ...first, items: [...first.items, discussion] },
          ...current.pages.slice(1),
        ],
      };
    },
  );
  void queryClient.invalidateQueries({ queryKey }).catch(() => undefined);
};
