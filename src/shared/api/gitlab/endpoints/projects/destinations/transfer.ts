import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { gitlabPost, gitlabPut } from '../../../client';
import type { Fields, Resource } from '../management';
import { getManagementAccess } from '../management-access';
import { canCreateTopLevel, type Destination, verifyDestination } from './api';

export async function transferResource(
  connection: GitLabConnection,
  resource: Resource,
  fields: Fields,
  destination: Destination | 'top' | undefined,
  signal: AbortSignal,
) {
  const { kind, id, fullPath } = resource;
  const path = `/${kind}/${id}`;
  if (destination === 'top') {
    if (
      kind !== 'groups' ||
      !resource.parent_id ||
      !fullPath.includes('/') ||
      Object.keys(fields).length
    )
      throw new LocalizedError('management.changed');
    const [access, canCreate] = await Promise.all([
      getManagementAccess(connection, resource, signal),
      canCreateTopLevel(connection, signal),
    ]);
    signal.throwIfAborted();
    if (!canCreate || access.transfer !== true)
      throw new LocalizedError('management.unavailable');
    await gitlabPost(connection, `${path}/transfer`, {}, signal);
    return;
  }
  const target = kind === 'projects' ? fields.namespace : fields.group_id;
  if (!destination || !Number.isSafeInteger(target) || Number(target) < 1)
    throw new LocalizedError('management.changed');
  await verifyDestination(connection, target, destination, signal, resource);
  signal.throwIfAborted();
  const move = kind === 'groups' ? gitlabPost : gitlabPut;
  await move(connection, `${path}/transfer`, fields, signal);
}
