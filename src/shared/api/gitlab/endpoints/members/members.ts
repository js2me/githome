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
import {
  fetchPaginatedItems,
  fetchPaginatedItemsByKey,
} from '../../fetch-paginated-items';
import type {
  InviteTarget,
  MemberAccess,
  ProjectInvitation,
  ProjectMember,
} from './contracts';

export type MembershipScope = { projectId: number } | { groupId: number };
export const resourcePath = (scope: MembershipScope) =>
  'groupId' in scope
    ? `/groups/${scope.groupId}`
    : `/projects/${scope.projectId}`;
const membersPath = (scope: MembershipScope) =>
  `${resourcePath(scope)}/members`;
const invitationsPath = (scope: MembershipScope) =>
  `${resourcePath(scope)}/invitations`;
const invitationPath = (scope: MembershipScope, email: string) =>
  `${invitationsPath(scope)}/${encodeURIComponent(email)}`;

export const getMembers = (
  connection: GitLabConnection,
  scope: MembershipScope,
  direct: boolean,
  signal: AbortSignal,
) =>
  fetchPaginatedItems<ProjectMember>(
    connection,
    `${membersPath(scope)}${direct ? '' : '/all'}`,
    {},
    signal,
    undefined,
    'no-store',
  );

export const getInvitations = async (
  connection: GitLabConnection,
  scope: MembershipScope,
  signal: AbortSignal,
) => {
  // GitLab 19.7 identifies pending invitations by email and may omit "id".
  // Keep private invitation tokens out of view models and import previews.
  const rows = await fetchPaginatedItemsByKey<ProjectInvitation>(
    (row) =>
      typeof row.invite_email === 'string'
        ? row.invite_email.toLowerCase()
        : undefined,
    connection,
    invitationsPath(scope),
    {},
    signal,
    undefined,
    'no-store',
  );
  return rows.map(
    ({ id, created_at, invite_email, access_level, expires_at }) => ({
      id,
      created_at,
      invite_email,
      access_level,
      expires_at,
    }),
  );
};

export const findGitlabUsers = (
  connection: GitLabConnection,
  search: string,
  signal: AbortSignal,
) =>
  fetchGitlabJson<GitLabUserDC[]>(connection, '/users', {
    query: { search: search.replace(/^@/, ''), active: true, per_page: 20 },
    signal,
  });

export async function inviteMember(
  connection: GitLabConnection,
  scope: MembershipScope,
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
    invitationsPath(scope),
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

export const updateMember = (
  connection: GitLabConnection,
  scope: MembershipScope,
  userId: number,
  access: MemberAccess,
  signal: AbortSignal,
) =>
  gitlabPut<{ id?: number }>(
    connection,
    `${membersPath(scope)}/${userId}`,
    access,
    signal,
  );

export const updateInvitation = (
  connection: GitLabConnection,
  scope: MembershipScope,
  email: string,
  access: MemberAccess,
  signal: AbortSignal,
) =>
  gitlabPut<unknown>(
    connection,
    invitationPath(scope, email),
    {
      ...access,
      expires_at: access.expires_at ? `${access.expires_at}T00:00:00Z` : null,
    },
    signal,
  );

export const removeMember = (
  connection: GitLabConnection,
  scope: MembershipScope,
  userId: number,
  unassign: boolean,
  signal: AbortSignal,
) =>
  gitlabDelete(
    connection,
    buildGitlabPath(`${membersPath(scope)}/${userId}`, {
      unassign_issuables: unassign || undefined,
      skip_subresources: 'groupId' in scope ? true : undefined,
    }),
    signal,
  );

export const revokeInvitation = (
  connection: GitLabConnection,
  scope: MembershipScope,
  email: string,
  signal: AbortSignal,
) => gitlabDelete(connection, invitationPath(scope, email), signal);
