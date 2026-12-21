import { gitlabApi } from '@/shared/api/gitlab';
import { GitLabApiError } from '@/shared/api/gitlab/client';
import type { GitLabRepositoryTreeItemDC } from '@/shared/api/gitlab/data-contracts';
import { fetchPaginatedItemsByKey } from '@/shared/api/gitlab/fetch-paginated-items';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { FileSystemFactory } from '../core/filesystem';

export function repositoryFiles(
  connection: GitLabConnection,
  project: number,
  sha: string,
): FileSystemFactory {
  return (signal, priority = true) => {
    const readFile = async (path: string) => {
      if (!path || path.startsWith('/') || path.split('/').includes('..'))
        return null;
      try {
        return await gitlabApi.getRepositoryFileContent(
          connection,
          project,
          path,
          sha,
          signal,
          priority,
        );
      } catch (error) {
        if (error instanceof GitLabApiError && error.status === 404)
          return null;
        throw error;
      }
    };
    return {
      listSourceFiles: async () => {
        const items =
          await fetchPaginatedItemsByKey<GitLabRepositoryTreeItemDC>(
            (item) => item.path,
            connection,
            `/projects/${project}/repository/tree`,
            { ref: sha, recursive: true },
            signal,
          );
        return items
          .filter((item) => item.type === 'blob')
          .map((item) => item.path);
      },
      readFile,
      fileExists: async (path) => (await readFile(path)) !== null,
      readDirectory: async (path) =>
        (
          await gitlabApi.getRepositoryTree(
            connection,
            project,
            sha,
            path,
            signal,
          )
        ).map((item) => item.path),
    };
  };
}
