import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { GitLabApiError, gitlabPost } from '../../../client';
import { checkBranch } from '../../protection/rules';
import type { Destination } from '../destinations/api';
import type { Fields, Resource } from '../management';
import { blockedByDeletion, getManagementAccess } from '../management-access';
import { changed, denied, uncertain, validBranch, validId } from './contracts';
import { readProject } from './read';

export async function createFork(
  connection: GitLabConnection,
  resource: Resource,
  fields: Fields,
  destination: Destination | undefined,
  signal: AbortSignal,
) {
  if (resource.kind !== 'projects' || !validId(resource.id)) throw changed();
  const source = { connection, id: resource.id, fullPath: resource.fullPath };
  const body = { ...fields };
  if ('branches' in body) {
    if (!validBranch(body.branches))
      throw new LocalizedError('forks.invalidBranch');
    const branch = await checkBranch(
      { connection, projectId: resource.id },
      body.branches,
      signal,
    );
    if (branch?.name !== body.branches)
      throw new LocalizedError('forks.invalidBranch');
  }
  const { data } = await readProject(source, signal);
  if (
    data.marked_for_deletion_at ||
    data.marked_for_deletion_on ||
    data.visibility !== resource.visibility ||
    data.archived !== resource.archived ||
    (body.mr_default_target_self !== undefined &&
      typeof body.mr_default_target_self !== 'boolean')
  )
    throw changed();
  const access = await getManagementAccess(connection, resource, signal);
  signal.throwIfAborted();
  if (access.fork !== true || blockedByDeletion(access)) throw denied();
  const created = await gitlabPost<
    Resource & {
      path_with_namespace?: string;
      forked_from_project?: { id: number };
      namespace?: { id: number };
    }
  >(connection, `/projects/${resource.id}/fork`, body, signal).catch(
    (error) => {
      signal.throwIfAborted();
      if (error instanceof GitLabApiError && error.status < 500)
        throw new LocalizedError('forks.rejected');
      throw uncertain();
    },
  );
  if (
    !validId(created?.id) ||
    created.id === resource.id ||
    created.path !== body.path ||
    created.forked_from_project?.id !== resource.id ||
    !created.path_with_namespace ||
    (destination &&
      (destination.id !== created.namespace?.id ||
        created.path_with_namespace !==
          `${destination.full_path}/${body.path}`))
  )
    throw uncertain();
  return created;
}
