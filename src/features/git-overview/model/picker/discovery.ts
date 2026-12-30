import type { InfiniteData } from '@tanstack/query-core';
import { queryClient } from 'mobx-tanstack-query/preset';
import type { GitLabProjectDC } from '@/shared/api/gitlab/data-contracts';
import { getProject } from '@/shared/api/gitlab/endpoints/projects/get-project';
import {
  gitlabConnectionKey,
  gitlabRestResourceKey,
} from '@/shared/api/gitlab/queries/core/keys';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { parseLocalRemote } from '@/shared/lib/local-copies/remote';
import type {
  LocalCheckout,
  LocalRemote,
} from '@/shared/lib/local-copies/types';
import type { FetchPageResult } from '@/shared/lib/query/create-infinite-fetch-query';
import { processCopies } from '../overview';

export interface Match {
  id: string;
  path: string;
  candidate?: string;
  registered?: boolean;
  project?: { id: number; path: string };
}

export function folderLabel(path: string, root?: string) {
  if (!root || path === root) return path;
  const separator = root.startsWith('/') ? '/' : '\\';
  const prefix = root.endsWith(separator) ? root : root + separator;
  return path.startsWith(prefix) ? path.slice(prefix.length) || path : path;
}

// Never send a path from an unknown SSH server to the active GitLab. A
// previously advertised host only permits lookup. The exact URL is checked
// again against live metadata before a folder can be added.
function advertisedHosts(connection: GitLabConnection) {
  const hosts = new Set<string>();
  const add = (project?: GitLabProjectDC) => {
    if (!project?.ssh_url_to_repo) return;
    const remote = parseLocalRemote('', project.ssh_url_to_repo);
    if (remote?.transport === 'ssh') hosts.add(sshEndpoint(remote));
  };
  for (const [, project] of queryClient.getQueriesData<GitLabProjectDC>({
    queryKey: ['gitlab-project-details', ...gitlabConnectionKey(connection)],
  }))
    add(project);
  for (const [, list] of queryClient.getQueriesData<
    InfiniteData<FetchPageResult<GitLabProjectDC>>
  >({
    queryKey: [...gitlabRestResourceKey(connection, '/projects'), 'infinite'],
  }))
    for (const page of list?.pages ?? []) page.items.forEach(add);
  return hosts;
}

const sshEndpoint = (remote: LocalRemote) =>
  JSON.stringify([remote.host, remote.port]);

export function projectCandidate(
  checkout: LocalCheckout,
  gitlabUrl: string,
  hosts?: ReadonlySet<string>,
) {
  const base = new URL(normalizeGitlabBaseUrl(gitlabUrl));
  const preferred =
    checkout.tracking?.remote ??
    (checkout.remotes.some((remote) => remote.name === 'origin')
      ? 'origin'
      : checkout.remotes[0]?.name);
  const remotes = checkout.remotes.filter(
    (remote) => remote.name === preferred,
  );
  if (
    remotes.length !== 1 ||
    (!checkout.tracking &&
      preferred !== 'origin' &&
      checkout.remotes.length !== 1)
  )
    return;
  const remote = remotes[0];
  let path = remote.path;
  if (remote.transport === 'web') {
    if (remote.origin !== base.origin) return;
    const prefix = base.pathname.slice(1).replace(/\/+$/, '');
    if (prefix && !path.startsWith(`${prefix}/`)) return;
    if (prefix) path = path.slice(prefix.length + 1);
  } else if (remote.host !== base.hostname && !hosts?.has(sshEndpoint(remote)))
    return;
  if (
    !/^[\w.-]+(?:\/[\w.-]+)+$/.test(path) ||
    path.split('/').some((part) => part === '.' || part === '..')
  )
    return;
  return { remote, path };
}

// Discovery is fully local. Only the next, explicit check may contact GitLab.
export function localCandidates(
  checkouts: readonly LocalCheckout[],
  connection: GitLabConnection,
  registered: ReadonlySet<string>,
): Match[] {
  const hosts = advertisedHosts(connection);
  return checkouts
    .filter(({ entry }) => entry.connectionId === connection.id)
    .map((checkout) => ({
      id: checkout.entry.id,
      path: checkout.entry.path,
      candidate: projectCandidate(checkout, connection.gitlabUrl, hosts)?.path,
      registered: registered.has(checkout.entry.path),
    }));
}

function matchesSsh(remote: LocalRemote, url?: string) {
  const advertised = parseLocalRemote('', url ?? '');
  return (
    advertised?.transport === 'ssh' &&
    advertised.host === remote.host &&
    advertised.path === remote.path &&
    advertised.port === remote.port
  );
}

export async function matchCopies(
  checkouts: LocalCheckout[],
  connection: GitLabConnection,
  signal: AbortSignal,
  checkAccount?: () => void,
  onChecked?: () => void,
) {
  const matches: Match[] = [];
  const hosts = advertisedHosts(connection);
  const requests = new Map<string, Promise<GitLabProjectDC>>();
  await processCopies(
    checkouts,
    async (checkout) => {
      checkAccount?.();
      const { entry } = checkout;
      if (entry.connectionId !== connection.id) return;
      const match: Match = { id: entry.id, path: entry.path };
      matches.push(match);
      const candidate = projectCandidate(checkout, connection.gitlabUrl, hosts);
      try {
        if (!candidate) return;
        const request =
          requests.get(candidate.path) ??
          getProject(connection, candidate.path, signal, 'no-store');
        requests.set(candidate.path, request);
        const project = await request;
        if (
          project.path_with_namespace !== candidate.path ||
          !Number.isSafeInteger(project.id) ||
          project.id <= 0
        )
          return;
        if (
          candidate.remote.transport === 'ssh' &&
          !matchesSsh(candidate.remote, project.ssh_url_to_repo)
        )
          return;
        match.project = { id: project.id, path: project.path_with_namespace };
      } catch {
        signal.throwIfAborted();
      } finally {
        if (!signal.aborted) onChecked?.();
      }
    },
    signal,
  );
  signal.throwIfAborted();
  return matches;
}
