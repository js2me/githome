import { fetchGitlabJson, GitLabApiError } from '@/shared/api/gitlab/client';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { parseBlobLocation } from '@/shared/lib/gitlab/links/blob';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';

type BlobLocation = NonNullable<ReturnType<typeof parseBlobLocation>>;

export async function resolveBlobTarget(
  connection: GitLabConnection,
  projectId: number,
  { parts, refType }: BlobLocation,
  signal: AbortSignal,
) {
  const first = parts[0];
  if (!refType && /^(?:[\da-f]{40}|[\da-f]{64})$/i.test(first)) {
    return { commit: first, file: parts.slice(1).join('/') };
  }

  // Unescaped slashes can be part of both the ref and the file path. Like
  // GitLab, look for the longest matching ref rather than guessing by depth.
  for (let end = parts.length - 1; end >= 1; end--) {
    const name = parts.slice(0, end).join('/');
    const branch = refType ? `refs/${refType}/${name}` : name;
    const file = parts.slice(end).join('/');
    const shortSha = !refType && end === 1 && /^[\da-f]{7,64}$/i.test(first);
    if (parts.length === 2 && !shortSha) return { branch, file };

    try {
      const revision = await fetchGitlabJson<{ id: string }>(
        connection,
        `/projects/${projectId}/repository/commits/${encodeURIComponent(branch)}`,
        { signal },
      );
      if (revision?.id) {
        return shortSha &&
          revision.id.toLowerCase().startsWith(first.toLowerCase())
          ? { commit: revision.id, file }
          : { branch, file };
      }
    } catch (error) {
      if (!(error instanceof GitLabApiError) || error.status !== 404)
        throw error;
    }
  }
  throw new LocalizedError('files.couldNotLoadTheFileContents');
}
