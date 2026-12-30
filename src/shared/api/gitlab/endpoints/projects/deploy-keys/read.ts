import { GitLabApiError, gitlabFetch, gitlabGraphql } from '../../../client';
import { fetchPaginatedItemsByKey } from '../../../fetch-paginated-items';
import { listRules } from '../../protection/rules';
import { getProject } from '../get-project';
import {
  changed,
  denied,
  isId,
  type KeyReport,
  type KeyScope,
  keyFor,
  type ProjectRef,
  pathFor,
  validPath,
} from './contracts';
import { parseKey, type WireKey } from './public';

interface Identity {
  currentUser?: { id: string };
  project?: {
    id: string;
    fullPath: string;
    archived: boolean;
    markedForDeletion: boolean;
    userPermissions?: { adminProject?: boolean };
  };
}

async function access(scope: KeyScope, signal: AbortSignal) {
  const data = await gitlabGraphql<Identity>(
    scope.connection,
    'query DeployKeyAccess($path:ID!){ currentUser { id } project(fullPath:$path) { id fullPath archived markedForDeletion userPermissions { adminProject } } }',
    { path: scope.fullPath },
    signal,
  );
  const actor = data.currentUser?.id;
  const project = data.project;
  if (
    !actor ||
    !/^gid:\/\/gitlab\/User\/[1-9]\d*$/.test(actor) ||
    !project ||
    project.userPermissions?.adminProject !== true ||
    project.archived !== false ||
    project.markedForDeletion !== false
  )
    throw denied();
  if (
    project.id !== `gid://gitlab/Project/${scope.id}` ||
    project.fullPath !== scope.fullPath
  )
    throw changed();
  return actor;
}

async function protection(scope: KeyScope, signal: AbortSignal) {
  try {
    const rules = await listRules(
      { connection: scope.connection, projectId: scope.id },
      signal,
    );
    const result: Record<number, string[]> = {};
    for (const rule of rules)
      for (const grant of rule.push_access_levels) {
        const key = grant.deploy_key_id;
        if (isId(key)) {
          result[key] ??= [];
          result[key].push(rule.name);
        }
      }
    for (const names of Object.values(result)) names.sort();
    return result;
  } catch {
    signal.throwIfAborted();
    // A scoped token may allow keys and omit protected branch access.
    return undefined;
  }
}

async function keys(scope: KeyScope, signal: AbortSignal) {
  const ids = new Set<number>();
  const values = await fetchPaginatedItemsByKey(
    (item: WireKey) => {
      if (!isId(item.id) || ids.has(item.id)) throw changed();
      ids.add(item.id);
      return item.id;
    },
    scope.connection,
    pathFor(scope),
    {},
    signal,
    undefined,
    'no-store',
  );
  const keys = await Promise.all(values.map(parseKey));
  if (new Set(keys.map((key) => key.fingerprint)).size !== keys.length)
    throw changed();
  return keys;
}

export async function readKeys(
  scope: KeyScope,
  signal: AbortSignal,
  source = false,
): Promise<KeyReport> {
  pathFor(scope);
  signal.throwIfAborted();
  const actor = await access(scope, signal);
  signal.throwIfAborted();
  const [items, branches] = await Promise.all([
    keys(scope, signal),
    source ? undefined : protection(scope, signal),
  ]);
  signal.throwIfAborted();
  return { scope: keyFor(scope), keys: items, actor, branches };
}

export async function getKey(scope: KeyScope, id: number, signal: AbortSignal) {
  if (!isId(id)) throw changed();
  const response = await gitlabFetch(
    scope.connection,
    `${pathFor(scope)}/${id}`,
    signal,
    { cache: 'no-store', redirect: 'error' },
  ).catch((error) => {
    if (error instanceof GitLabApiError && error.status === 404)
      throw changed();
    throw error;
  });
  const key = await parseKey(await response.json());
  const date = response.headers.get('Date');
  if (key.id !== id) throw changed();
  return {
    key,
    date:
      date && Number.isFinite(Date.parse(date))
        ? new Date(date).toUTCString()
        : undefined,
  };
}

export async function readSource(
  scope: KeyScope,
  input: string,
  actor: string,
  signal: AbortSignal,
) {
  const value = input.trim().replace(/^#(?=\d+$)/, '');
  const number = /^[1-9]\d*$/.test(value);
  if (!validPath(value) && !(number && isId(Number(value)))) throw denied();
  const project = await getProject(scope.connection, value, signal, 'no-store');
  if (
    project.id === scope.id ||
    !isId(project.id) ||
    (number
      ? project.id !== Number(value)
      : project.path_with_namespace !== value)
  )
    throw changed();
  const source: ProjectRef = {
    id: project.id,
    fullPath: project.path_with_namespace,
  };
  const report = await readKeys(
    { ...source, connection: scope.connection },
    signal,
    true,
  );
  if (actor !== report.actor) throw changed();
  return { source, keys: report.keys };
}
