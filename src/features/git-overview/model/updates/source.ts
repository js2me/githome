import {
  LocalCopyUiError,
  localError,
} from '@/features/local-copies/model/context';
import { resolveRemote } from '@/features/local-copies/model/match';
import { GitLabApiError } from '@/shared/api/gitlab/client';
import type { GitLabProjectDC } from '@/shared/api/gitlab/data-contracts';
import { getProject } from '@/shared/api/gitlab/endpoints/projects/get-project';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { t } from '@/shared/lib/i18n';
import type { LocalCheckout } from '@/shared/lib/local-copies/types';
import { isOnline } from '@/shared/lib/query/connectivity';
import { trackingRemote } from '../overview';

// Share fresh metadata across copies in one command only. A saved project can
// point to a namespace that has since moved or been assigned to another repo.
export function checkSources(
  connection: GitLabConnection,
  signal: AbortSignal,
) {
  const requests = new Map<number | string, Promise<GitLabProjectDC>>();
  const load = (account: GitLabConnection, id: number | string) => {
    signal.throwIfAborted();
    if (!isOnline()) throw new LocalCopyUiError('sync.failed');
    const pending = requests.get(id);
    if (pending) return pending;
    const request = getProject(account, id, signal, 'no-store').then(
      (project) => {
        if (
          !Number.isSafeInteger(project.id) ||
          project.id <= 0 ||
          !project.path_with_namespace ||
          (typeof id === 'number'
            ? project.id !== id
            : project.path_with_namespace !== id)
        )
          throw new LocalCopyUiError('localCopies.wrongRepository');
        return project;
      },
    );
    requests.set(id, request);
    return request;
  };
  return async (expected: LocalCheckout, sourceId?: number) => {
    const remote = trackingRemote(expected);
    if (!remote || expected.entry.connectionId !== connection.id)
      throw new LocalCopyUiError('localCopies.wrongRepository');
    const project = await load(connection, expected.entry.projectId);
    const source = await resolveRemote(
      remote,
      connection,
      project,
      signal,
      load,
    );
    if (!source || (sourceId !== undefined && source.id !== sourceId))
      throw new LocalCopyUiError('localCopies.wrongRepository');
    return {
      source,
      defaults: {
        defaultBranch: source.default_branch,
        projectDefaultBranch: project.default_branch,
        sourceProjectId: source.id,
      },
    };
  };
}

export function operationError(error: unknown, fetchCheckout?: LocalCheckout) {
  if (
    error instanceof LocalCopyUiError &&
    error.key !== 'localCopies.gitFailed'
  )
    return localError(error);
  if (error instanceof GitLabApiError && [401, 403, 404].includes(error.status))
    return t('sync.checkAccess');
  const tracking = fetchCheckout?.tracking;
  return tracking
    ? t('sync.fetchFailed', {
        branch: [tracking.remote, tracking.branch].join('/'),
      })
    : t('sync.failed');
}
