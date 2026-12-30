import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  GitLabApiError,
  GitLabGraphqlError,
  gitlabGraphql,
} from '../../../client';
import { fetchPaginatedItemsByKey } from '../../../fetch-paginated-items';
import { positive } from '../../merge-requests/approval-rules/contracts';
import { listRules } from '../../protection/rules';
import { branches } from '../approvals/rules';
import {
  basePath,
  type CheckAccess,
  type CheckReport,
  type CheckScope,
  changed,
  denied,
  keyFor,
} from './contracts';
import { parseService } from './normalize';

interface Identity {
  currentUser?: { id?: string };
  project?: {
    id?: string;
    fullPath?: string;
    archived?: boolean;
    markedForDeletion?: boolean;
    userPermissions?: { adminProject?: boolean; adminAllResources?: boolean };
    maxAccessLevel?: { integerValue?: number };
    external?: { available?: boolean };
  };
}
const query = `query StatusServicesAccess($path: ID!){
  currentUser { id }
  project(fullPath:$path){
    id fullPath archived markedForDeletion
    maxAccessLevel { integerValue }
    userPermissions { adminProject adminAllResources }
    external: licensedFeatureAvailability(feature: EXTERNAL_STATUS_CHECKS){ available }
  }
}`;
async function readAccess(
  scope: CheckScope,
  signal: AbortSignal,
): Promise<CheckAccess> {
  const key = keyFor(scope);
  const response = await gitlabGraphql<Identity>(
    scope.connection,
    query,
    { path: scope.fullPath },
    signal,
  );
  const { project } = response;
  const actor = response.currentUser?.id;
  if (!actor || !/^gid:\/\/gitlab\/User\/[1-9]\d*$/.test(actor) || !project)
    throw denied();
  if (
    project.id !== `gid://gitlab/Project/${scope.id}` ||
    project.fullPath !== scope.fullPath
  )
    throw changed();
  const admin = project.userPermissions?.adminAllResources === true;
  const level = project.maxAccessLevel?.integerValue ?? 0;
  if (
    project.archived !== false ||
    project.markedForDeletion !== false ||
    project.external?.available !== true ||
    project.userPermissions?.adminProject !== true ||
    (!admin && level !== 40 && level !== 50)
  )
    throw denied();
  return { key, actor, level, admin };
}
async function readServices(scope: CheckScope, signal: AbortSignal) {
  const ids = new Set<number>();
  const data = await fetchPaginatedItemsByKey(
    (raw: { id?: unknown }) => {
      if (!positive(raw?.id) || ids.has(raw.id)) throw changed();
      ids.add(raw.id);
      return raw.id;
    },
    scope.connection,
    basePath(scope),
    {},
    signal,
    undefined,
    'no-store',
  );
  const services = await Promise.all(
    data.map((item) => parseService(scope, item)),
  );
  return services.sort((a, b) => a.id - b.id);
}
export async function readServicesReport(
  scope: CheckScope,
  signal: AbortSignal,
): Promise<CheckReport> {
  signal.throwIfAborted();
  try {
    const access = await readAccess(scope, signal);
    signal.throwIfAborted();
    const [services, refs] = await Promise.all([
      readServices(scope, signal),
      listRules({ connection: scope.connection, projectId: scope.id }, signal)
        .then(branches)
        .catch(() => undefined),
    ]);
    signal.throwIfAborted();
    return { access, services, branches: refs };
  } catch (error) {
    signal.throwIfAborted();
    if (
      error instanceof LocalizedError &&
      error.key.startsWith('statusServices.')
    )
      throw error;
    if (
      error instanceof GitLabGraphqlError ||
      (error instanceof GitLabApiError &&
        [401, 403, 404].includes(error.status))
    )
      throw denied();
    throw new LocalizedError('statusServices.failed');
  }
}
