import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { GitLabBranchDC } from '../../data-contracts';
import { fetchPaginatedItemsByKey } from '../../fetch-paginated-items';

export const getProjectBranches = async (
  connection: GitLabConnection,
  projectId: number,
  signal?: AbortSignal,
): Promise<GitLabBranchDC[]> =>
  fetchPaginatedItemsByKey<GitLabBranchDC>(
    (item) => item.name,
    connection,
    `/projects/${projectId}/repository/branches`,
    {},
    signal,
  );
