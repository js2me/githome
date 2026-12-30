import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  fetchGitlabJson,
  GitLabApiError,
  gitlabFetch,
  gitlabPut,
} from '../../client';
import { mirrorHost, type ToolScope } from './tools';
import { mirrorRevision } from './verification';

interface PullSettings {
  enabled: boolean;
  mirror_trigger_builds: boolean;
  mirror_overwrites_diverged_branches: boolean;
  only_mirror_protected_branches: boolean | null;
  mirror_branch_regex: string | null;
}
export type PullMirror = PullSettings & {
  host: string;
  status: string;
  https: boolean;
  revision: string;
};
function path(scope: ToolScope) {
  if (scope.resource.kind !== 'projects')
    throw new LocalizedError('management.changed');
  return `/projects/${scope.resource.id}/mirror/pull`;
}
export async function getPullMirror(
  scope: ToolScope,
): Promise<PullMirror | null> {
  try {
    const data = await fetchGitlabJson<
      PullSettings & { id?: number; url: string; update_status: string }
    >(scope.connection, path(scope), {
      signal: scope.signal,
      cache: 'no-store',
    });
    return {
      host: mirrorHost(data.url),
      https: URL.parse(data.url)?.protocol === 'https:',
      revision: await mirrorRevision(data.url, [
        data.id,
        data.enabled,
        data.mirror_trigger_builds,
        data.mirror_overwrites_diverged_branches,
        data.only_mirror_protected_branches,
        data.mirror_branch_regex,
      ]),
      status: data.update_status,
      enabled: data.enabled,
      mirror_trigger_builds: data.mirror_trigger_builds,
      mirror_overwrites_diverged_branches:
        data.mirror_overwrites_diverged_branches,
      only_mirror_protected_branches: data.only_mirror_protected_branches,
      mirror_branch_regex: data.mirror_branch_regex,
    };
  } catch (error) {
    if (error instanceof GitLabApiError && error.status === 404) return null;
    throw error;
  }
}
export function pullFields(form: FormData, current?: PullMirror | null) {
  const fields: Record<string, string | boolean> = {};
  const address = String(form.get('url') ?? '').trim();
  const user = String(form.get('user') ?? '').trim();
  const password = String(form.get('password') ?? '');
  if (!address && current === null)
    throw new LocalizedError('management.pullUrl');
  if (address) {
    let url: URL;
    try {
      url = new URL(address);
    } catch {
      throw new LocalizedError('management.pullUrl');
    }
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname.length <= 1
    )
      throw new LocalizedError('management.pullUrl');
    fields.url = url.href;
  }
  if (user || password) {
    if ((!address && !current?.https) || !user || !password)
      throw new LocalizedError('management.mirrorCredentials');
    fields.auth_user = user;
    fields.auth_password = password;
  }
  for (const key of [
    'enabled',
    'mirror_trigger_builds',
    'mirror_overwrites_diverged_branches',
  ])
    fields[key] = form.has(key);
  const filter = form.get('filter');
  if (filter === 'pattern') {
    const pattern = String(form.get('pattern') ?? '').trim();
    if (!pattern) throw new LocalizedError('management.regex');
    fields.mirror_branch_regex = pattern;
  } else fields.only_mirror_protected_branches = filter === 'protected';
  return fields;
}
export async function savePullMirror(
  scope: ToolScope,
  form: FormData,
  current?: PullMirror | null,
) {
  await gitlabPut(
    scope.connection,
    path(scope),
    pullFields(form, current),
    scope.signal,
  );
}
export async function syncPullMirror(scope: ToolScope, force: boolean) {
  await gitlabFetch(
    scope.connection,
    path(scope) + (force ? '?force=true' : ''),
    scope.signal,
    { method: 'POST' },
  );
}
