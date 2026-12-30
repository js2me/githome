import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { gitlabDelete, gitlabPost } from '../../../client';
import type { GitLabMergeRequestDC } from '../../../data-contracts';
import { fetchPaginatedItems } from '../../../fetch-paginated-items';

export interface MergeRequestBlock {
  id: number;
  blocking_merge_request?: GitLabMergeRequestDC | null;
  blocked_merge_request?: GitLabMergeRequestDC | null;
}

const path = (projectId: number, iid: number, reverse = false) =>
  `/projects/${projectId}/merge_requests/${iid}/${reverse ? 'blockees' : 'blocks'}`;

export const listDependencies = (
  connection: GitLabConnection,
  projectId: number,
  iid: number,
  signal?: AbortSignal,
  reverse = false,
) =>
  fetchPaginatedItems<MergeRequestBlock>(
    connection,
    path(projectId, iid, reverse),
    {},
    signal,
    undefined,
    'no-store',
  );

export const addDependency = (
  connection: GitLabConnection,
  projectId: number,
  iid: number,
  blockingId: number,
) =>
  gitlabPost<MergeRequestBlock>(connection, path(projectId, iid), {
    blocking_merge_request_id: blockingId,
  });

export const removeDependency = (
  connection: GitLabConnection,
  projectId: number,
  iid: number,
  blockId: number,
) => gitlabDelete(connection, `${path(projectId, iid)}/${blockId}`);
