import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  buildGitlabRequestHeaders,
  fetchGitlabJson,
  GitLabApiError,
  resolveGitlabRequestUrl,
} from '../../../client';
import type { GitLabGroupDC, GitLabProjectDC } from '../../../data-contracts';
import { getCurrentUserId } from '../../get-current-user';
import { projectAccess, requestTarget } from '../access-requests';
import type { ProjectMember } from '../contracts';
import { type MembershipScope, resourcePath } from '../members';

export interface Candidate {
  id: number;
  name: string;
  path: string;
}
export type ShareGroup = GitLabGroupDC & {
  plan?: string;
  parent_id?: number | null;
  prevent_sharing_groups_outside_hierarchy?: boolean;
  shared_with_groups?: unknown;
};
export const changed = () => new LocalizedError('teamLinks.changed');
export const denied = () => new LocalizedError('teamLinks.denied');
export const uncertain = () => new LocalizedError('teamLinks.uncertain');
export const validId = (n: unknown): n is number =>
  typeof n === 'number' && Number.isSafeInteger(n) && n > 0;
export const active = (resource: GitLabProjectDC | GitLabGroupDC) =>
  !resource.archived &&
  !resource.marked_for_deletion_at &&
  !resource.marked_for_deletion_on;
export const candidate = (
  resource: GitLabProjectDC | GitLabGroupDC,
): Candidate => {
  const path =
    resource &&
    ('full_path' in resource
      ? resource.full_path
      : resource.path_with_namespace);
  if (
    !validId(resource?.id) ||
    typeof resource.name !== 'string' ||
    !resource.name ||
    typeof path !== 'string' ||
    !path
      .split('/')
      .every(
        (part) =>
          !!part && part !== '.' && part !== '..' && !part.includes('\0'),
      )
  )
    throw changed();
  return { id: resource.id, name: resource.name, path };
};
export const sameCandidate = (a: Candidate, b: Candidate) =>
  a.id === b.id && a.name === b.name && a.path === b.path;

export function captureAccount(connection: GitLabConnection) {
  const account = { ...connection };
  const verify = () => {
    if (
      (connection.provider && connection.provider !== 'gitlab') ||
      account.id !== connection.id ||
      account.provider !== connection.provider ||
      account.credentialsRevision !== connection.credentialsRevision ||
      account.gitlabUrl !== connection.gitlabUrl ||
      account.gitToken !== connection.gitToken
    )
      throw changed();
  };
  verify();
  return { account, verify };
}

export async function actorId(
  connection: GitLabConnection,
  signal: AbortSignal,
) {
  const actor = await getCurrentUserId(connection, signal);
  if (!validId(actor)) throw denied();
  return actor;
}

export function readGroup(
  connection: GitLabConnection,
  id: number,
  signal: AbortSignal,
) {
  if (!validId(id)) throw changed();
  return fetchGitlabJson<ShareGroup>(connection, `/groups/${id}`, {
    query: { with_projects: false },
    signal,
    cache: 'no-store',
  });
}
export function readProject(
  connection: GitLabConnection,
  id: number,
  signal: AbortSignal,
) {
  if (!validId(id)) throw changed();
  return fetchGitlabJson<GitLabProjectDC>(connection, `/projects/${id}`, {
    signal,
    cache: 'no-store',
  });
}

export async function groupAccess(
  connection: GitLabConnection,
  id: number,
  actor: number,
  signal: AbortSignal,
) {
  if (!validId(id) || !validId(actor)) throw changed();
  try {
    const member = await fetchGitlabJson<ProjectMember>(
      connection,
      `/groups/${id}/members/all/${actor}`,
      { signal, cache: 'no-store' },
    );
    if (member?.id !== actor || !validId(member.access_level)) throw changed();
    return member.access_level;
  } catch (error) {
    if (error instanceof GitLabApiError && [403, 404].includes(error.status))
      return 0;
    throw error;
  }
}

export async function readTarget(
  connection: GitLabConnection,
  scope: MembershipScope,
  actor: number,
  signal: AbortSignal,
) {
  if ('groupId' in scope) {
    const [group, level] = await Promise.all([
      readGroup(connection, scope.groupId, signal),
      groupAccess(connection, scope.groupId, actor, signal),
    ]);
    const item = candidate(group);
    if (item.id !== scope.groupId || !('full_path' in group)) throw changed();
    const target = requestTarget(group, level);
    return {
      item,
      access: target?.access ?? 0,
      minimal: target?.minimal ?? false,
      withinHierarchy: group.prevent_sharing_groups_outside_hierarchy === true,
      links: group.shared_with_groups,
    };
  }
  const project = await readProject(connection, scope.projectId, signal);
  const item = candidate(project);
  if (item.id !== scope.projectId || !('path_with_namespace' in project))
    throw changed();
  const target = requestTarget(project, projectAccess(project));
  return {
    item,
    access: target?.access ?? 0,
    minimal: false,
    withinHierarchy: false,
    links: project.shared_with_groups,
  };
}

// Sharing and team imports can affect many accounts at once. Never retry
// a write whose outcome could not be confirmed by GitLab.
export async function submit(
  connection: GitLabConnection,
  scope: MembershipScope,
  suffix: string,
  body: Record<string, unknown> | undefined,
  signal: AbortSignal,
): Promise<unknown> {
  signal.throwIfAborted();
  try {
    const response = await fetch(
      resolveGitlabRequestUrl(
        connection.gitlabUrl,
        `/api/v4${resourcePath(scope)}${suffix}`,
      ),
      {
        method: body ? 'POST' : 'DELETE',
        headers: buildGitlabRequestHeaders(connection.gitlabUrl, {
          'PRIVATE-TOKEN': connection.gitToken,
          ...(body && { 'Content-Type': 'application/json' }),
        }),
        redirect: 'error',
        cache: 'no-store',
        signal,
        body: body && JSON.stringify(body),
      },
    );
    if ([401, 403].includes(response.status)) throw denied();
    if ([404, 409].includes(response.status)) throw changed();
    if ([400, 422, 429].includes(response.status))
      throw new LocalizedError('teamLinks.rejected');
    if (!body && response.status === 204) return;
    if (body && [200, 201].includes(response.status))
      return await response.json();
    throw uncertain();
  } catch (error) {
    if (error instanceof LocalizedError) throw error;
    throw uncertain();
  }
}
