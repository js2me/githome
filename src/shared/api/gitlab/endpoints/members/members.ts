import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  buildGitlabPath,
  fetchGitlabJson,
  gitlabDelete,
  gitlabPost,
  gitlabPut,
} from '../../client';
import type { GitLabUserDC } from '../../data-contracts';
import { fetchPaginatedItems } from '../../fetch-paginated-items';
import type {
  InviteTarget,
  MemberAccess,
  ProjectInvitation,
  ProjectMember,
} from './contracts';

const membersPath = (projectId: number) => `/projects/${projectId}/members`;
const invitationsPath = (projectId: number) =>
  `/projects/${projectId}/invitations`;
const invitationPath = (projectId: number, email: string) =>
  `${invitationsPath(projectId)}/${encodeURIComponent(email)}`;

export const getProjectMembers = (
  connection: GitLabConnection,
  projectId: number,
  direct: boolean,
  signal: AbortSignal,
) =>
  fetchPaginatedItems<ProjectMember>(
    connection,
    `${membersPath(projectId)}${direct ? '' : '/all'}`,
    {},
    signal,
  );

export const getProjectInvitations = (
  connection: GitLabConnection,
  projectId: number,
  signal: AbortSignal,
) =>
  fetchPaginatedItems<ProjectInvitation>(
    connection,
    invitationsPath(projectId),
    {},
    signal,
  );

export const findGitlabUsers = (
  connection: GitLabConnection,
  search: string,
  signal: AbortSignal,
) =>
  fetchGitlabJson<GitLabUserDC[]>(connection, '/users', {
    query: { search: search.replace(/^@/, ''), active: true, per_page: 20 },
    signal,
  });

export async function inviteProjectMember(
  connection: GitLabConnection,
  projectId: number,
  target: InviteTarget,
  access: MemberAccess,
  signal: AbortSignal,
): Promise<'success' | 'queued'> {
  // Using the invitation endpoint also handles instances that require admin approval.
  const result = await gitlabPost<{
    status: 'success' | 'error';
    message?: Record<string, string> | string;
    queued_users?: Record<string, string>;
  }>(
    connection,
    invitationsPath(projectId),
    {
      ...('user_id' in target ? { user_id: String(target.user_id) } : target),
      access_level: access.access_level,
      ...(access.expires_at ? { expires_at: access.expires_at } : {}),
    },
    signal,
  );
  if (result.status !== 'success') {
    const { message } = result;
    throw new LocalizedError(
      'team.inviteFailed',
      undefined,
      typeof message === 'string'
        ? message
        : Object.values(message ?? {}).join(', '),
    );
  }
  return Object.keys(result.queued_users ?? {}).length ? 'queued' : 'success';
}

export const updateProjectMember = (
  connection: GitLabConnection,
  projectId: number,
  userId: number,
  access: MemberAccess,
  signal: AbortSignal,
) =>
  gitlabPut<{ id?: number }>(
    connection,
    `${membersPath(projectId)}/${userId}`,
    access,
    signal,
  );

export const updateProjectInvitation = (
  connection: GitLabConnection,
  projectId: number,
  email: string,
  access: MemberAccess,
  signal: AbortSignal,
) =>
  gitlabPut<unknown>(
    connection,
    invitationPath(projectId, email),
    {
      ...access,
      expires_at: access.expires_at ? `${access.expires_at}T00:00:00Z` : null,
    },
    signal,
  );

export const removeProjectMember = (
  connection: GitLabConnection,
  projectId: number,
  userId: number,
  unassign: boolean,
  signal: AbortSignal,
) =>
  gitlabDelete(
    connection,
    buildGitlabPath(`${membersPath(projectId)}/${userId}`, {
      unassign_issuables: unassign || undefined,
    }),
    signal,
  );

export const revokeProjectInvitation = (
  connection: GitLabConnection,
  projectId: number,
  email: string,
  signal: AbortSignal,
) => gitlabDelete(connection, invitationPath(projectId, email), signal);
