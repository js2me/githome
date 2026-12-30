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
import { gzipArchive, mirrorRevision } from './verification';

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
    const blob = await response.blob();
    if (!(await gzipArchive(blob)))
      throw new LocalizedError('management.notReady');
    return blob;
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
  auth_method?: string;
  mirror_branch_regex?: string | null;
  host_keys?: { fingerprint_sha256: string }[];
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
  const user = String(form.get('user') ?? '').trim();
  const password = String(form.get('password') ?? '');
  if (user && (ssh || url.username))
    throw new LocalizedError('management.invalidMirror');
  if (user) url.username = encodeURIComponent(user);
  if (password && (!url.username || ssh))
    throw new LocalizedError('management.invalidMirror');
  if (password) url.password = encodeURIComponent(password);
  return {
    url: url.href,
    enabled: false,
    auth_method: ssh ? 'ssh_public_key' : 'password',
    ...mirrorSettings(form, ssh),
  };
}
function mirrorSettings(form: FormData, ssh: boolean, current?: Mirror) {
  const pattern = String(form.get('pattern') ?? '').trim();
  const filter = form.get('filter');
  if (filter === 'pattern' && !pattern)
    throw new LocalizedError('management.regex');
  const hostKeys = String(form.get('hostKeys') ?? '')
    .split(/\r?\n/)
    .map((key) => key.trim())
    .filter(Boolean);
  if (
    ssh &&
    hostKeys.some(
      (key) =>
        !/^(?:\S+\s+)?(?:ssh-[\w-]+|ecdsa-sha2-[\w-]+|sk-\S+)\s+[A-Za-z0-9+/]+={0,2}(?:\s.*)?$/.test(
          key,
        ),
    )
  )
    throw new LocalizedError('management.invalidHostKeys');
  const protectedOnly = filter === 'protected' || form.has('protected');
  const divergent = form.has('divergent');
  const useKey = form.get('authentication') === 'ssh_public_key';
  return {
    ...(current && ssh && form.has('authentication') && current.ssh !== useKey
      ? { auth_method: useKey ? 'ssh_public_key' : 'password' }
      : {}),
    ...(ssh && hostKeys.length ? { host_keys: hostKeys } : {}),
    ...(filter === 'pattern'
      ? pattern === current?.pattern
        ? {}
        : { mirror_branch_regex: pattern }
      : !current?.pattern && current?.only_protected_branches === protectedOnly
        ? {}
        : { only_protected_branches: protectedOnly }),
    ...(current?.keep_divergent_refs !== divergent
      ? { keep_divergent_refs: divergent }
      : {}),
  };
}

function mirrorsPath(scope: ToolScope) {
  if (scope.resource.kind !== 'projects')
    throw new LocalizedError('management.changed');
  return `/projects/${scope.resource.id}/remote_mirrors`;
}
async function mirrorInfo(data: MirrorResponse) {
  if (!Number.isSafeInteger(data.id) || data.id < 1)
    throw new LocalizedError('management.mirrorError');
  const ssh = data.auth_method
    ? data.auth_method === 'ssh_public_key'
    : data.url?.startsWith('ssh://');
  const fingerprints =
    data.host_keys?.map((k) => k.fingerprint_sha256).sort() ?? [];
  return {
    id: data.id,
    host: mirrorHost(data.url),
    enabled: data.enabled,
    status: data.update_status,
    lastSuccess: data.last_successful_update_at,
    only_protected_branches: data.only_protected_branches,
    keep_divergent_refs: data.keep_divergent_refs,
    pattern: data.mirror_branch_regex,
    sshTransport: URL.parse(data.url)?.protocol === 'ssh:',
    fingerprints,
    ssh,
    revision: await mirrorRevision(data.url, [
      data.id,
      data.enabled,
      data.only_protected_branches,
      data.keep_divergent_refs,
      data.mirror_branch_regex,
      fingerprints,
    ]),
  };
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
  return Promise.all(data.map(mirrorInfo));
}
export async function verifyMirror(scope: ToolScope, expected: Mirror) {
  try {
    const data = await fetchGitlabJson<MirrorResponse>(
      scope.connection,
      `${mirrorsPath(scope)}/${expected.id}`,
      { signal: scope.signal, cache: 'no-store' },
    );
    const current = await mirrorInfo(data);
    if (
      current.revision === expected.revision &&
      (!data.auth_method || expected.ssh === current.ssh)
    )
      return;
  } catch (error) {
    if (!(error instanceof GitLabApiError && error.status === 404)) throw error;
  }
  throw new LocalizedError('management.mirrorChanged');
}
export type Mirror = Awaited<ReturnType<typeof listMirrors>>[number];
export type MirrorAction = 'enabled' | 'sync' | 'delete' | 'publicKey';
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
  action: MirrorAction | FormData,
) {
  const { connection, signal } = scope;
  const path = `${mirrorsPath(scope)}/${mirror.id}`;
  if (action instanceof FormData) {
    const fields = mirrorSettings(action, mirror.sshTransport, mirror);
    if (Object.keys(fields).length)
      await gitlabPut(connection, path, fields, signal);
  } else if (action === 'sync')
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
