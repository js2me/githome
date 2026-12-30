import { readImagePreview } from '@/shared/lib/diff/images/limits';
import { isFullCommitSha } from '@/shared/lib/gitlab/commit-sha';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { getImageMimeType } from '@/shared/lib/image-path';
import { gitlabFetch, normalizeGitlabBaseUrl } from '../../client';
import { enqueueGitLabFileContentRequest } from '../../file-content-request-queue';

const getImageRevision = (
  read: (response: Response) => Promise<Blob>,
  connection: GitLabConnection,
  projectId: number,
  filePath: string,
  ref: string,
  signal?: AbortSignal,
): Promise<{ blob: Blob; commitId?: string }> =>
  enqueueGitLabFileContentRequest(
    `${connection.id}\0${normalizeGitlabBaseUrl(connection.gitlabUrl)}`,
    async () => {
      const encodedPath = encodeURIComponent(filePath);
      const params = new URLSearchParams({ ref, lfs: 'true' });
      const response = await gitlabFetch(
        connection,
        `/projects/${projectId}/repository/files/${encodedPath}/raw?${params}`,
        signal,
        {
          redirect: 'error',
          cache: isFullCommitSha(ref) ? undefined : 'no-store',
        },
      );
      const raw = await read(response);
      const mimeType = getImageMimeType(filePath);
      const blob =
        !raw.type.startsWith('image/') && mimeType
          ? new Blob([raw], { type: mimeType })
          : raw;
      const commitId = response.headers.get('X-Gitlab-Commit-Id');
      return commitId && isFullCommitSha(commitId)
        ? { blob, commitId }
        : { blob };
    },
    signal,
  );

export const getRepositoryFileImage = async (
  connection: GitLabConnection,
  projectId: number,
  filePath: string,
  ref: string,
  signal?: AbortSignal,
) =>
  (
    await getImageRevision(
      readImagePreview,
      connection,
      projectId,
      filePath,
      ref,
      signal,
    )
  ).blob;

export const getRepositoryFileBlob = async (
  connection: GitLabConnection,
  projectId: number,
  filePath: string,
  ref: string,
  signal?: AbortSignal,
): Promise<{ blob: Blob; content: string; commitId?: string }> => {
  const revision = await getImageRevision(
    (response) => response.blob(),
    connection,
    projectId,
    filePath,
    ref,
    signal,
  );
  return { ...revision, content: await revision.blob.text() };
};
