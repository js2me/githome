import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { GitLabRepositoryTreeItemDC } from '../../data-contracts';
import { fetchPaginatedItemsByKey } from '../../fetch-paginated-items';

export const getRepositoryTree = async (
  connection: GitLabConnection,
  projectId: number,
  ref: string,
  path?: string,
  signal?: AbortSignal,
  options?: { recursive?: boolean },
): Promise<GitLabRepositoryTreeItemDC[]> =>
  fetchPaginatedItemsByKey<GitLabRepositoryTreeItemDC>(
    (item) => item.path,
    connection,
    `/projects/${projectId}/repository/tree`,
    {
      ref,
      ...(path && { path }),
      ...(options?.recursive && { recursive: true }),
    },
    signal,
  );
