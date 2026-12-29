import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  fetchGitlabJson,
  GitLabApiError,
  gitlabDelete,
  gitlabFetch,
  gitlabPost,
  gitlabPut,
} from '../../client';
import { fetchPaginatedItems } from '../../fetch-paginated-items';
import type { Resource } from '../projects/management';

export type ToolScope = {
  connection: GitLabConnection;
  resource: Resource;
  signal: AbortSignal;
};
const exportPath = ({ resource }: ToolScope) =>
  `/${resource.kind}/${resource.id}/export`;
export async function startExport(scope: ToolScope) {
  await gitlabFetch(scope.connection, exportPath(scope), scope.signal, {
    method: 'POST',
  });
}
export async function exportStatus(scope: ToolScope) {
  if (scope.resource.kind === 'groups') return;
  const result = await fetchGitlabJson<{ export_status: string }>(
    scope.connection,
    exportPath(scope),
    { signal: scope.signal, cache: 'no-store' },
  );
  return result.export_status;
}
export async function downloadExport(scope: ToolScope) {
  try {
    const response = await gitlabFetch(
      scope.connection,
      `${exportPath(scope)}/download`,
      scope.signal,
      { cache: 'no-store' },
    );
    return await response.blob();
  } catch (error) {
    if (error instanceof GitLabApiError && error.status === 404)
      throw new LocalizedError('management.notReady');
    throw error;
  }
}

interface MirrorResponse {
  id: number;
  url: string;
  enabled: boolean;
  update_status: string;
  last_successful_update_at?: string;
  only_protected_branches: boolean;
  keep_divergent_refs: boolean;
}
export function mirrorHost(value: string) {
  try {
    const url = new URL(value);
    return ['https:', 'http:', 'ssh:', 'git:'].includes(url.protocol)
      ? url.host
      : '—';
  } catch {
    return '—';
  }
}
export function mirrorFields(form: FormData) {
  let url: URL;
  try {
    url = new URL(String(form.get('mirror')));
  } catch {
    throw new LocalizedError('management.invalidMirror');
  }
  if (
    !['https:', 'ssh:'].includes(url.protocol) ||
    url.search ||
    url.hash ||
    url.password ||
    !url.hostname ||
    url.pathname.length <= 1
  )
    throw new LocalizedError('management.invalidMirror');
  const ssh = url.protocol === 'ssh:';
  const password = String(form.get('password') ?? '');
  if (password && (!url.username || ssh))
    throw new LocalizedError('management.invalidMirror');
  if (password) url.password = password;
  return {
    url: url.href,
    enabled: false,
    auth_method: ssh ? 'ssh_public_key' : 'password',
    only_protected_branches: form.has('protected'),
    keep_divergent_refs: form.has('divergent'),
  };
}

function mirrorsPath(scope: ToolScope) {
  if (scope.resource.kind !== 'projects')
    throw new LocalizedError('management.changed');
  return `/projects/${scope.resource.id}/remote_mirrors`;
}
export async function listMirrors(scope: ToolScope) {
  const data = await fetchPaginatedItems<MirrorResponse>(
    scope.connection,
    mirrorsPath(scope),
    {},
    scope.signal,
    undefined,
    'no-store',
  );
  return data.map(
    ({
      id,
      url,
      enabled,
      update_status,
      last_successful_update_at,
      only_protected_branches,
      keep_divergent_refs,
    }) => ({
      id,
      host: mirrorHost(url),
      enabled,
      status: update_status,
      lastSuccess: last_successful_update_at,
      only_protected_branches,
      keep_divergent_refs,
    }),
  );
}
export type Mirror = Awaited<ReturnType<typeof listMirrors>>[number];
export type MirrorAction =
  | 'enabled'
  | 'only_protected_branches'
  | 'keep_divergent_refs'
  | 'sync'
  | 'delete'
  | 'publicKey';
export function addMirror(scope: ToolScope, form: FormData) {
  const fields = mirrorFields(form);
  return gitlabPost(
    scope.connection,
    mirrorsPath(scope),
    fields,
    scope.signal,
  ).then(() => undefined);
}
export async function changeMirror(
  scope: ToolScope,
  mirror: Mirror,
  action: MirrorAction,
) {
  const { connection, signal } = scope;
  const path = `${mirrorsPath(scope)}/${mirror.id}`;
  if (action === 'sync')
    await gitlabFetch(connection, `${path}/sync`, signal, { method: 'POST' });
  else if (action === 'publicKey') {
    const data = await fetchGitlabJson<{ public_key: string }>(
      connection,
      `${path}/public_key`,
      { signal, cache: 'no-store' },
    );
    return data.public_key;
  } else if (action === 'delete') await gitlabDelete(connection, path, signal);
  else await gitlabPut(connection, path, { [action]: !mirror[action] }, signal);
}
