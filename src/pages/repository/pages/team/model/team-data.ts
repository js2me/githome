import type { GitLabProjectDC } from '@/shared/api/gitlab/data-contracts';
import type {
  GroupMembership,
  ProjectInvitation,
  ProjectMember,
} from '@/shared/api/gitlab/endpoints/members/contracts';
import { getGroupMemberships } from '@/shared/api/gitlab/endpoints/members/group-memberships';
import {
  getProjectInvitations,
  getProjectMembers,
} from '@/shared/api/gitlab/endpoints/members/members';
import { fetchCachedProject } from '@/shared/api/gitlab/queries/projects/cache';
import type { TeamScope } from './team';

type Result<T> = { data: T; error?: never } | { data?: never; error: unknown };
export type TeamData = {
  project: Result<GitLabProjectDC>;
  access: number;
  direct: Result<ProjectMember[]>;
  effective: Result<ProjectMember[]>;
  invitations: Result<ProjectInvitation[]>;
  groupMemberships: GroupMembership[];
};

const resultOf = async <T>(request: Promise<T>): Promise<Result<T>> => {
  try {
    return { data: await request };
  } catch (error) {
    return { error };
  }
};

export async function loadTeam(
  { connection, projectId }: TeamScope,
  signal: AbortSignal,
): Promise<TeamData> {
  const direct = resultOf(
    getProjectMembers(connection, projectId, true, signal),
  );
  const effective = resultOf(
    getProjectMembers(connection, projectId, false, signal),
  );
  const project = await resultOf(
    fetchCachedProject(connection, projectId, signal),
  );
  const permissions = project.data?.permissions;
  const access = Math.max(
    permissions?.project_access?.access_level ?? 0,
    permissions?.group_access?.access_level ?? 0,
  );
  const invitations =
    access >= 40 && !signal.aborted
      ? resultOf(getProjectInvitations(connection, projectId, signal))
      : Promise.resolve({ data: [] });
  const path = project.data?.path_with_namespace;
  const groups =
    path && !signal.aborted && project.data?.namespace?.kind !== 'user'
      ? getGroupMemberships(connection, path, signal).catch(() => [])
      : Promise.resolve([]);
  const [directResult, effectiveResult, invitationsResult, groupMemberships] =
    await Promise.all([direct, effective, invitations, groups]);
  return {
    project,
    access,
    direct: directResult,
    effective: effectiveResult,
    invitations: invitationsResult,
    groupMemberships,
  };
}
