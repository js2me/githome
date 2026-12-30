import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  fetchGitlabJson,
  gitlabDelete,
  gitlabPatch,
  gitlabPost,
} from '../../client';
import type { GitLabBranchDC } from '../../data-contracts';
import { fetchPaginatedItemsByKey } from '../../fetch-paginated-items';

export interface Access {
  id?: number;
  access_level?: number | null;
  access_level_description?: string;
  user_id?: number | null;
  group_id?: number | null;
  deploy_key_id?: number | null;
  member_role_id?: number | null;
  member_role_name?: string | null;
}
export interface Rule {
  id?: number;
  name: string;
  inherited?: boolean;
  allow_force_push: boolean;
  code_owner_approval_required?: boolean;
  merge_access_levels: Access[];
  push_access_levels: Access[];
  unprotect_access_levels?: Access[];
}
export interface Scope {
  connection: GitLabConnection;
  projectId: number;
}
const path = (id: number) => `/projects/${id}/protected_branches`;
const item = (id: number, name: string) => {
  if (!name || name === '.' || name === '..')
    throw new LocalizedError('protection.changed');
  const encoded = encodeURIComponent(name).replaceAll('*', '%2A');
  return `${path(id)}/${encoded}`;
};
export function listRules(
  { connection, projectId }: Scope,
  signal: AbortSignal,
) {
  return fetchPaginatedItemsByKey(
    // A group and a project can both protect a branch of the same name.
    (rule: Rule) =>
      rule.name && JSON.stringify([!!rule.inherited, rule.name, rule.id]),
    connection,
    path(projectId),
    {},
    signal,
    undefined,
    'no-store',
  );
}
export function listRuleBranches(
  { connection, projectId }: Scope,
  signal: AbortSignal,
) {
  return fetchPaginatedItemsByKey(
    (branch: { name: string }) => branch.name,
    connection,
    `/projects/${projectId}/repository/branches`,
    {},
    signal,
    undefined,
    'no-store',
  );
}
export function checkBranch(
  { connection, projectId }: Scope,
  name: string,
  signal: AbortSignal,
) {
  return fetchGitlabJson<GitLabBranchDC>(
    connection,
    `/projects/${projectId}/repository/branches/${encodeURIComponent(name)}`,
    { signal, cache: 'no-store' },
  );
}
export function createRule(
  { connection, projectId }: Scope,
  body: unknown,
  signal: AbortSignal,
) {
  return gitlabPost<Rule>(connection, path(projectId), body, signal);
}
export function updateRule(
  { connection, projectId }: Scope,
  name: string,
  body: unknown,
  signal: AbortSignal,
) {
  return gitlabPatch<Rule>(connection, item(projectId, name), body, signal);
}
export function deleteRule(
  { connection, projectId }: Scope,
  name: string,
  signal: AbortSignal,
) {
  return gitlabDelete(connection, item(projectId, name), signal);
}
