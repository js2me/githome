import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { buildGitlabPath, fetchGitlabJson, gitlabFetch } from '../../client';
import type { GitLabGroupDC, GitLabProjectDC } from '../../data-contracts';
import { fetchPaginatedItems } from '../../fetch-paginated-items';
import { getCurrentUserId } from '../get-current-user';
import { getProject } from '../projects/get-project';
import {
  type AccessRequest,
  assignableRoles,
  type ProjectMember,
} from './contracts';
import { type MembershipScope, resourcePath } from './members';

type Group = GitLabGroupDC & { parent_id?: number | null; plan?: string };
export interface RequestTarget {
  scope: MembershipScope;
  fullPath: string;
  access: number;
  minimal: boolean;
}
export type RequestDecision =
  | { type: 'approve'; role: number }
  | { type: 'deny' };

export function projectAccess(project?: GitLabProjectDC) {
  return Math.max(
    project?.permissions?.project_access?.access_level ?? 0,
    project?.permissions?.group_access?.access_level ?? 0,
  );
}

export function requestTarget(
  resource: GitLabProjectDC | Group | undefined,
  access: number,
): RequestTarget | undefined {
  if (
    !resource ||
    !Number.isSafeInteger(resource.id) ||
    resource.id <= 0 ||
    resource.archived ||
    resource.marked_for_deletion_on ||
    resource.marked_for_deletion_at ||
    !Number.isSafeInteger(access)
  )
    return;
  if ('full_path' in resource) {
    if (access < 50 || !resource.full_path) return;
    return {
      scope: { groupId: resource.id },
      fullPath: resource.full_path,
      access,
      minimal:
        resource.parent_id == null &&
        !resource.full_path.includes('/') &&
        resource.plan !== 'free',
    };
  }
  if (access < 40 || !resource.path_with_namespace) return;
  return {
    scope: { projectId: resource.id },
    fullPath: resource.path_with_namespace,
    access,
    minimal: false,
  };
}

export const requestRoles = (
  target: Pick<RequestTarget, 'access' | 'minimal'>,
) => {
  const roles = target.minimal ? [5, ...assignableRoles] : assignableRoles;
  return roles.filter((role) => role <= target.access);
};

export const mayApprove = (request: AccessRequest) =>
  request.state === 'active' && !request.locked;

export async function listAccessRequests(
  connection: GitLabConnection,
  scope: MembershipScope,
  signal: AbortSignal,
) {
  const items = await fetchPaginatedItems<AccessRequest>(
    connection,
    `${resourcePath(scope)}/access_requests`,
    {},
    signal,
    undefined,
    'no-store',
  );
  if (
    items.some(
      (item) =>
        !Number.isSafeInteger(item.id) ||
        item.id <= 0 ||
        typeof item.username !== 'string' ||
        !item.username ||
        typeof item.name !== 'string' ||
        typeof item.requested_at !== 'string' ||
        !Number.isFinite(Date.parse(item.requested_at)),
    )
  )
    throw new LocalizedError('gitlab.gitlabReturnedAnInvalidList');
  return items;
}

async function currentTarget(
  connection: GitLabConnection,
  scope: MembershipScope,
  actor: number,
  signal: AbortSignal,
) {
  if ('projectId' in scope) {
    const project = await getProject(
      connection,
      scope.projectId,
      signal,
      'no-store',
    );
    return requestTarget(project, projectAccess(project));
  }
  const path = resourcePath(scope);
  const [group, membership] = await Promise.all([
    fetchGitlabJson<Group>(connection, path, {
      signal,
      cache: 'no-store',
      query: { with_projects: false },
    }),
    fetchGitlabJson<ProjectMember>(connection, `${path}/members/all/${actor}`, {
      signal,
      cache: 'no-store',
    }),
  ]);
  if (membership.id !== actor) return;
  return requestTarget(group, membership.access_level);
}

export async function reviewAccessRequest(
  connection: GitLabConnection,
  target: RequestTarget,
  request: AccessRequest,
  decision: RequestDecision,
  signal: AbortSignal,
) {
  const stale = () => new LocalizedError('team.requestChanged');
  const { scope } = target;
  if (
    !Number.isSafeInteger(request.id) ||
    request.id <= 0 ||
    (decision.type === 'approve' &&
      (!mayApprove(request) || !requestRoles(target).includes(decision.role)))
  )
    throw stale();
  signal.throwIfAborted();
  const actor = await getCurrentUserId(connection, signal);
  if (
    !actor ||
    !Number.isSafeInteger(actor) ||
    actor < 1 ||
    actor === request.id
  )
    throw stale();
  const fresh = await currentTarget(connection, scope, actor, signal);
  if (
    !fresh ||
    resourcePath(fresh.scope) !== resourcePath(scope) ||
    fresh.fullPath !== target.fullPath ||
    (decision.type === 'approve' &&
      !requestRoles(fresh).includes(decision.role))
  )
    throw stale();

  // GitLab identifies requests by user ID. A withdrawn and re-submitted
  // request for that same account must receive a new decision.
  const pending = await listAccessRequests(connection, scope, signal);
  const current = pending.find((item) => item.id === request.id);
  if (
    !current ||
    current.username !== request.username ||
    current.requested_at !== request.requested_at ||
    (decision.type === 'approve' && !mayApprove(current))
  )
    throw stale();
  signal.throwIfAborted();
  const path = `${resourcePath(scope)}/access_requests/${request.id}`;
  if (decision.type === 'deny') {
    await gitlabFetch(connection, path, signal, { method: 'DELETE' });
    return;
  }
  const result = await gitlabFetch(
    connection,
    buildGitlabPath(`${path}/approve`, { access_level: decision.role }),
    signal,
    { method: 'PUT' },
  );
  const member = (await result
    .json()
    .catch(() => null)) as ProjectMember | null;
  if (member?.id !== request.id || member.access_level !== decision.role)
    throw stale();
}
