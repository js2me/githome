import { fetchGitlabJson, GitLabApiError } from '@/shared/api/gitlab/client';
import type {
  GitLabGroupDC,
  GitLabProjectDC,
} from '@/shared/api/gitlab/data-contracts';
import { getCurrentUserId } from '@/shared/api/gitlab/endpoints/get-current-user';
import {
  listAccessRequests,
  projectAccess,
  type RequestTarget,
  requestTarget,
} from '@/shared/api/gitlab/endpoints/members/access-requests';
import type {
  AccessRequest,
  GroupMembership,
  ProjectInvitation,
  ProjectMember,
} from '@/shared/api/gitlab/endpoints/members/contracts';
import { getGroupMemberships } from '@/shared/api/gitlab/endpoints/members/group-memberships';
import {
  getInvitations,
  getMembers,
  resourcePath,
} from '@/shared/api/gitlab/endpoints/members/members';
import { getProject } from '@/shared/api/gitlab/endpoints/projects/get-project';
import type { TeamScope } from './team';

type Result<T> = { data: T; error?: never } | { data?: never; error: unknown };
export type TeamData = {
  project?: Result<GitLabProjectDC>;
  userError?: unknown;
  access: number;
  direct: Result<ProjectMember[]>;
  effective: Result<ProjectMember[]>;
  invitations: Result<ProjectInvitation[]>;
  requests?: Result<{ target: RequestTarget; items: AccessRequest[] }>;
  groupMemberships: GroupMembership[];
};

async function loadRequests(
  scope: TeamScope,
  resource: GitLabProjectDC | GitLabGroupDC | undefined,
  access: number,
  signal: AbortSignal,
  refreshGroup = false,
): Promise<TeamData['requests']> {
  if (!access || signal.aborted) return;
  try {
    const current = refreshGroup
      ? await fetchGitlabJson<GitLabGroupDC>(
          scope.connection,
          resourcePath(scope),
          { signal, cache: 'no-store', query: { with_projects: false } },
        )
      : resource;
    const target = requestTarget(current, access);
    if (!target || resourcePath(scope) !== resourcePath(target.scope)) return;
    const items = await listAccessRequests(scope.connection, scope, signal);
    return { data: { target, items } };
  } catch (error) {
    if (
      error instanceof GitLabApiError &&
      [401, 403, 404].includes(error.status)
    )
      return;
    return { error };
  }
}

const resultOf = async <T>(request: Promise<T>): Promise<Result<T>> => {
  try {
    return { data: await request };
  } catch (error) {
    return { error };
  }
};

export async function loadTeam(
  scope: TeamScope,
  signal: AbortSignal,
  refresh = false,
): Promise<TeamData> {
  const { connection } = scope;
  const direct = resultOf(getMembers(connection, scope, true, signal));
  const effective = resultOf(getMembers(connection, scope, false, signal));
  if ('groupId' in scope) {
    const [user, directResult, effectiveResult] = await Promise.all([
      resultOf(getCurrentUserId(connection, signal)),
      direct,
      effective,
    ]);
    const level =
      effectiveResult.data?.find((member) => member.id === user.data)
        ?.access_level ?? 0;
    // Only group owners can grant group membership.
    const access = requestTarget(scope.group, level)?.access ?? 0;
    const [invitations, requests] = await Promise.all([
      access && !signal.aborted
        ? resultOf(getInvitations(connection, scope, signal))
        : { data: [] },
      loadRequests(scope, scope.group, access, signal, refresh),
    ]);
    return {
      userError: user.error,
      access,
      direct: directResult,
      effective: effectiveResult,
      invitations,
      requests,
      groupMemberships: [],
    };
  }
  const { projectId } = scope;
  // Saved project details may retain a higher role after a demotion.
  const project = await resultOf(
    getProject(connection, projectId, signal, 'no-store'),
  );
  const access =
    requestTarget(project.data, projectAccess(project.data))?.access ?? 0;
  const invitations =
    access >= 40 && !signal.aborted
      ? resultOf(getInvitations(connection, scope, signal))
      : Promise.resolve({ data: [] });
  const path = project.data?.path_with_namespace;
  const groups =
    path && !signal.aborted && project.data?.namespace?.kind !== 'user'
      ? getGroupMemberships(connection, path, signal).catch(() => [])
      : Promise.resolve([]);
  const [
    directResult,
    effectiveResult,
    invitationsResult,
    groupMemberships,
    requests,
  ] = await Promise.all([
    direct,
    effective,
    invitations,
    groups,
    loadRequests(scope, project.data, access, signal),
  ]);
  return {
    project,
    access,
    direct: directResult,
    effective: effectiveResult,
    invitations: invitationsResult,
    requests,
    groupMemberships,
  };
}
