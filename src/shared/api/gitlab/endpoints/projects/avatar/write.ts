import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { gitlabFetch } from '../../../client';
import type { ToolScope } from '../../administration/tools';
import { getResource } from '../management';
import { blockedByDeletion, getManagementAccess } from '../management-access';
import { equalPictures, validateAvatar } from './file';
import { avatarReference, fromRepository, readAvatar } from './read';

export interface AvatarSnapshot {
  address: string | null;
  image: Blob | null;
  repository: boolean;
}

export async function loadAvatar(scope: ToolScope): Promise<AvatarSnapshot> {
  const { connection, resource, signal } = scope;
  const current = await getResource(
    connection,
    resource.kind,
    resource.id,
    signal,
  );
  signal.throwIfAborted();
  if (
    current.id !== resource.id ||
    current.fullPath !== resource.fullPath ||
    current.pending ||
    current.archived ||
    current.avatar_url === undefined
  )
    throw new LocalizedError('management.changed');
  const address = avatarReference(connection, current.avatar_url);
  const repository = fromRepository(current, address);
  const image = current.avatar_url
    ? await readAvatar(connection, current, signal, address).catch((error) => {
        signal.throwIfAborted();
        if (!repository) throw error;
        // Uploading a custom avatar never overwrites a repository file.
        return null;
      })
    : null;
  return { address, image, repository };
}

export async function updateAvatar(
  scope: ToolScope,
  original: AvatarSnapshot,
  file: File | null,
) {
  if (file) await validateAvatar(file);
  else if (!original.image || original.repository)
    throw new LocalizedError('resourceAvatar.changed');
  const { connection, resource, signal } = scope;
  const current = await loadAvatar(scope);
  // GitLab can replace an upload in place without changing its URL.
  if (
    original.address?.split('?')[0] !== current.address?.split('?')[0] ||
    !(await equalPictures(original.image, current.image))
  )
    throw new LocalizedError('resourceAvatar.changed');
  const access = await getManagementAccess(connection, resource, signal);
  if (access.edit !== true || blockedByDeletion(access))
    throw new LocalizedError('management.editAccessChanged');
  signal.throwIfAborted();
  const body = new FormData();
  body.set('avatar', file ?? '');
  await gitlabFetch(connection, `/${resource.kind}/${resource.id}`, signal, {
    method: 'PUT',
    body,
    redirect: 'error',
  });
  // An accepted write with an unavailable follow-up must not be retried
  // automatically. Show the user the refreshed state before another edit.
  try {
    const saved = await loadAvatar(scope);
    if (saved.repository ? !file : await equalPictures(file, saved.image))
      return saved;
  } catch {
    signal.throwIfAborted();
  }
  return undefined;
}
