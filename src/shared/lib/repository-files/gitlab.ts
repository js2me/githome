import { type GitLabCommitDC, gitlabApi } from '@/shared/api/gitlab';
import { buildGitlabPath, gitlabFetch } from '@/shared/api/gitlab/client';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { isImagePath } from '@/shared/lib/image-path';
import { parseFetchPageResult } from '@/shared/lib/query/create-infinite-fetch-query';
import type { RepositoryFilesSource } from './contracts';

export function gitlabFilesSource(
  connection: GitLabConnection,
  projectId: number,
): RepositoryFilesSource {
  return {
    key: ['gitlab', ...gitlabConnectionKey(connection), projectId],
    loadBranches: (signal) =>
      gitlabApi.getProjectBranches(connection, projectId, signal),
    async loadCommits(ref, cursor, signal) {
      const page = cursor ? Number(cursor) : 1;
      const response = await gitlabFetch(
        connection,
        buildGitlabPath(`/projects/${projectId}/repository/commits`, {
          ref_name: ref,
          per_page: 30,
          page,
        }),
        signal,
      );
      const {
        items,
        hasNextPage,
        page: currentPage,
      } = await parseFetchPageResult<GitLabCommitDC>(response, page, 30);
      return {
        items,
        nextCursor: hasNextPage ? String(currentPage + 1) : undefined,
      };
    },
    loadFolder: (ref, path, signal) =>
      gitlabApi.getRepositoryTree(
        connection,
        projectId,
        ref,
        path || undefined,
        signal,
      ),
    async loadFile(ref, path, signal) {
      return isImagePath(path)
        ? gitlabApi.getRepositoryFileBlob(
            connection,
            projectId,
            path,
            ref,
            signal,
          )
        : {
            content: await gitlabApi.getRepositoryFileContent(
              connection,
              projectId,
              path,
              ref,
              signal,
            ),
          };
    },
    searchPaths: (ref, query, signal) =>
      gitlabApi.searchProjectBlobs(
        connection,
        projectId,
        `filename:*${query}*`,
        ref,
        signal,
      ),
    searchContents: (ref, query, signal) =>
      gitlabApi.searchProjectBlobs(connection, projectId, query, ref, signal),
  };
}
