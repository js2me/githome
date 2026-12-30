import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { GitLabApiError, gitlabFetch } from '../../../client';
import type { Resource } from '../management';

export type AvatarSubject = Pick<Resource, 'kind' | 'id'>;

export function avatarPath({ kind, id }: AvatarSubject) {
  if (!Number.isSafeInteger(id) || id <= 0)
    throw new LocalizedError('gitlab.missingIdInTheGitlabResponse');
  return `/${kind}/${id}/avatar`;
}

// Only GitLab's numeric cache version is useful here. Signed parameters and
// account tokens from the original URL must not reach navigation or query keys.
export function avatarReference(
  connection: GitLabConnection,
  address: string | null,
) {
  if (!address) return null;
  const url = URL.parse(address, normalizeGitlabBaseUrl(connection.gitlabUrl));
  if (!url) return null;
  const version = url.searchParams.get('v');
  return (
    url.pathname + (version && /^\d+$/.test(version) ? `?v=${version}` : '')
  );
}

export function fromRepository(
  subject: AvatarSubject,
  reference?: string | null,
) {
  return (
    subject.kind === 'projects' &&
    !!reference &&
    /\/-\/avatar(?:\?|$)/.test(reference)
  );
}

async function picture(
  connection: GitLabConnection,
  path: string,
  signal: AbortSignal,
) {
  const response = await gitlabFetch(connection, path, signal, {
    cache: 'no-store',
    redirect: 'error',
  });
  const blob = await response.blob();
  if (
    !blob.size ||
    (blob.type &&
      !/^image\//i.test(blob.type) &&
      blob.type !== 'application/octet-stream')
  )
    throw new LocalizedError('resourceAvatar.unavailable');
  return blob;
}

// Use the authenticated endpoint even when avatar_url points to another host.
// Redirects must never forward account credentials or contact a third party.
export async function readAvatar(
  connection: GitLabConnection,
  subject: AvatarSubject,
  signal: AbortSignal,
  address?: string | null,
) {
  const path = avatarPath(subject);
  if (!fromRepository(subject, avatarReference(connection, address ?? null)))
    return picture(connection, path, signal);

  // GitLab's /-/avatar route also exposes a logo from the repository root.
  // The upload endpoint returns 404 for these. Match FileDetector in Git order.
  for (const extension of ['gif', 'jpg', 'png']) {
    try {
      return await picture(
        connection,
        `/projects/${subject.id}/repository/files/logo.${extension}/raw?ref=HEAD`,
        signal,
      );
    } catch (error) {
      if (!(error instanceof GitLabApiError) || error.status !== 404)
        throw error;
    }
  }
  throw new LocalizedError('resourceAvatar.unavailable');
}
