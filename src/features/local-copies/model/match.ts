import { GitLabApiError, gitlabFetch } from '@/shared/api/gitlab/client';
import type {
  GitLabMergeRequestDC,
  GitLabProjectDC,
} from '@/shared/api/gitlab/data-contracts';
import { fetchCachedProject } from '@/shared/api/gitlab/queries/projects/cache';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { parseLocalRemote } from '@/shared/lib/local-copies/remote';
import type {
  LocalCheckout,
  LocalRemote,
} from '@/shared/lib/local-copies/types';

const sameSsh = (left: LocalRemote, right: LocalRemote) =>
  right.transport === 'ssh' &&
  left.host === right.host &&
  left.port === right.port &&
  left.path === right.path;

const projectPaths = (
  remote: LocalRemote,
  connection: GitLabConnection,
  project: GitLabProjectDC,
) => {
  const base = new URL(normalizeGitlabBaseUrl(connection.gitlabUrl));
  const prefix = base.pathname.slice(1).replace(/\/+$/, '');
  const relative = !prefix
    ? remote.path
    : remote.path.startsWith(`${prefix}/`)
      ? remote.path.slice(prefix.length + 1)
      : '';
  if (remote.transport === 'web')
    return remote.origin === base.origin && relative ? [relative] : [];
  const ssh = parseLocalRemote('', project.ssh_url_to_repo ?? '');
  if (ssh && sameSsh(remote, ssh)) return [project.path_with_namespace];
  const matchesHost =
    (remote.host === base.hostname && remote.port === '22') ||
    (ssh?.host === remote.host && ssh?.port === remote.port);
  return matchesHost
    ? [...new Set([remote.path, relative].filter(Boolean))]
    : [];
};

export async function resolveRemote(
  remote: LocalRemote,
  connection: GitLabConnection,
  project: GitLabProjectDC,
  signal: AbortSignal,
  loadProject = fetchCachedProject,
) {
  for (const path of projectPaths(remote, connection, project)) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(path);
    } catch {
      continue;
    }
    if (
      !/^[\w.-]+(?:\/[\w.-]+)+$/.test(decoded) ||
      decoded.split('/').some((part) => part === '.' || part === '..')
    )
      continue;
    let source: GitLabProjectDC;
    try {
      source =
        decoded === project.path_with_namespace
          ? project
          : await loadProject(connection, decoded, signal);
    } catch (error) {
      if (error instanceof GitLabApiError && [403, 404].includes(error.status))
        continue;
      throw error;
    }
    const ssh =
      remote.transport === 'ssh' &&
      parseLocalRemote('', source.ssh_url_to_repo ?? '');
    if (ssh && !sameSsh(remote, ssh)) continue;
    if (
      source.id === project.id ||
      source.forked_from_project?.id === project.id
    )
      return source;
  }
}

export async function sourceProjects(
  checkout: LocalCheckout,
  connection: GitLabConnection,
  project: GitLabProjectDC,
  signal: AbortSignal,
) {
  const preferred = [checkout.tracking?.remote, 'origin'];
  const ordered = new Set([
    ...preferred,
    ...checkout.remotes.map(({ name }) => name),
  ]);
  const matches: { id: number; remote: string }[] = [];
  for (const name of ordered) {
    const remotes = checkout.remotes.filter((remote) => remote.name === name);
    const results = await Promise.all(
      remotes.map((remote) =>
        resolveRemote(remote, connection, project, signal),
      ),
    );
    for (const source of results)
      if (source && name) matches.push({ id: source.id, remote: name });
    if (preferred.includes(name) && matches.length) return matches;
  }
  return matches;
}

const sourceBranch = (
  checkout: LocalCheckout,
  sources: { remote: string }[],
) => {
  if (!checkout.tracking) return checkout.branch;
  return sources.some((item) => item.remote === checkout.tracking?.remote)
    ? checkout.tracking.branch
    : undefined;
};

const atHead = (mr: GitLabMergeRequestDC, head: string | null) =>
  !!head && (mr.diff_refs?.head_sha || mr.sha) === head;

const matchesSource = (
  mr: GitLabMergeRequestDC,
  sourceIds: ReadonlySet<number>,
  branch: string | null,
  head: string | null,
) =>
  sourceIds.has(mr.source_project_id ?? -1) &&
  (branch ? mr.source_branch === branch : atHead(mr, head));

export function rankRequests(
  requests: GitLabMergeRequestDC[],
  sourceIds: ReadonlySet<number>,
  branch: string | null,
  head: string | null,
) {
  const candidates = requests.filter(
    (mr) => mr.state === 'opened' && matchesSource(mr, sourceIds, branch, head),
  );
  const exact = candidates.filter((mr) => atHead(mr, head));
  return exact.length ? exact : candidates;
}

export async function findRequests(
  checkout: LocalCheckout,
  connection: GitLabConnection,
  project: GitLabProjectDC,
  sources: { id: number; remote: string }[],
  signal: AbortSignal,
) {
  if (!sources.length || !checkout.head) return [];
  const branch = sourceBranch(checkout, sources);
  if (branch === undefined) return [];
  const requests = new Map<number, GitLabMergeRequestDC>();
  for (let page = 1; ; page++) {
    const query = new URLSearchParams({
      state: 'opened',
      scope: 'all',
      per_page: '100',
      page: String(page),
    });
    if (branch) query.set('source_branch', branch);
    const response = await gitlabFetch(
      connection,
      `/projects/${project.id}/merge_requests?${query}`,
      signal,
    );
    const result = (await response.json()) as GitLabMergeRequestDC[];
    for (const request of result) requests.set(request.iid, request);
    if (result.length < 100 && !response.headers.get('x-next-page')) break;
    if (page >= 100) throw new Error('GitLab pagination limit');
  }
  return rankRequests(
    [...requests.values()],
    new Set(sources.map((item) => item.id)),
    branch,
    checkout.head,
  );
}

export async function matchesRequest(
  checkout: LocalCheckout,
  connection: GitLabConnection,
  project: GitLabProjectDC,
  mr: GitLabMergeRequestDC,
  signal: AbortSignal,
) {
  const sources = await sourceProjects(checkout, connection, project, signal);
  const branch = sourceBranch(checkout, sources);
  return (
    branch !== undefined &&
    matchesSource(
      mr,
      new Set(sources.map((item) => item.id)),
      branch,
      checkout.head,
    )
  );
}
