import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { GitLabMergeRequestDC } from '../../../data-contracts';
import { fetchPaginatedItems } from '../../../fetch-paginated-items';

export function getOpenMergeRequestsCreatedBefore(
  connection: GitLabConnection,
  projectId: number,
  cutoff: number,
  signal: AbortSignal,
) {
  return fetchPaginatedItems<GitLabMergeRequestDC>(
    connection,
    `/projects/${projectId}/merge_requests`,
    {
      scope: 'all',
      state: 'opened',
      created_before: new Date(cutoff).toISOString(),
      order_by: 'created_at',
      sort: 'asc',
    },
    signal,
    undefined,
    'no-store',
  );
}

interface StateEvent {
  id: number;
  state: string;
  created_at: string;
}

export function getMergeRequestStateEvents(
  connection: GitLabConnection,
  projectId: number,
  iid: number,
  signal: AbortSignal,
) {
  return fetchPaginatedItems<StateEvent>(
    connection,
    `/projects/${projectId}/merge_requests/${iid}/resource_state_events`,
    {},
    signal,
    undefined,
    'no-store',
  );
}
