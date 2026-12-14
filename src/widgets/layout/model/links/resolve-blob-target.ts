import { fetchGitlabJson, GitLabApiError } from '@/shared/api/gitlab/client';
import { isFullCommitSha } from '@/shared/lib/gitlab/commit-sha';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { parseBlobLocation } from '@/shared/lib/gitlab/links/blob';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isOnline } from '@/shared/lib/query/connectivity';
import { readSavedQuery } from '@/shared/lib/query/read-saved-query';
import { isTransportError } from '@/shared/lib/query/transport-error';
import { gitlabFilesSource } from '@/shared/lib/repository-files/gitlab';
import { repositoryFilesKey } from '@/shared/lib/repository-files/queries';

type BlobLocation = NonNullable<ReturnType<typeof parseBlobLocation>>;

async function lookupRevision(
  connection: GitLabConnection,
  projectId: number,
  branch: string,
  signal: AbortSignal,
) {
  try {
    const revision = await fetchGitlabJson<{ id: string }>(
      connection,
      `/projects/${projectId}/repository/commits/${encodeURIComponent(branch)}`,
      { signal },
    );
    return revision?.id;
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof GitLabApiError && error.status === 404) return;
    throw error;
  }
}

export async function resolveBlobTarget(
  connection: GitLabConnection,
  projectId: number,
  { parts, refType }: BlobLocation,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const first = parts[0];
  if (!refType && isFullCommitSha(first)) {
    return { commit: first, file: parts.slice(1).join('/') };
  }

  // Unescaped slashes can be part of both the ref and the file path. Like
  // GitLab, look for the longest matching ref rather than guessing by depth.
  const source = gitlabFilesSource(connection, projectId);
  let offline = !isOnline();
  for (let end = parts.length - 1; end >= 1; end--) {
    const name = parts.slice(0, end).join('/');
    const branch = refType ? `refs/${refType}/${name}` : name;
    const file = parts.slice(end).join('/');
    const shortSha = !refType && end === 1 && /^[\da-f]{7,64}$/i.test(first);
    if (parts.length === 2 && !shortSha) return { branch, file };

    if (!offline) {
      try {
        const sha = await lookupRevision(connection, projectId, branch, signal);
        if (!sha) continue;
        return shortSha && sha.toLowerCase().startsWith(first.toLowerCase())
          ? { commit: sha, file }
          : { branch, file };
      } catch (error) {
        if (!isTransportError(error)) throw error;
        offline = true;
      }
    }
    if (readSavedQuery(repositoryFilesKey(source, 'file', branch, file)))
      return { branch, file };
  }
  throw new LocalizedError(
    offline ? 'connection.offline' : 'files.couldNotLoadTheFileContents',
  );
}
