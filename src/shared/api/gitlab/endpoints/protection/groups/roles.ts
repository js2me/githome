import { hashKey } from '@tanstack/query-core';
import { accessFields } from '@/shared/lib/gitlab/protection/rules';
import { fetchPaginatedItems } from '../../../fetch-paginated-items';
import type { ToolScope } from '../../administration/tools';
import { serverVersion } from '../../administration/version';
import type { Rule } from '../rules';

export interface GroupRole {
  id: number;
  name: string;
  group_id: number | null;
  base_access_level: number;
}

export function positive(id: unknown): id is number {
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0;
}

export async function groupRoles({
  connection,
  resource,
  signal,
}: ToolScope): Promise<GroupRole[]> {
  // 19.2–19.3 require an optional feature flag. Do not send custom grants
  // when the server may silently drop their member_role_id.
  const version = await serverVersion(connection, signal);
  if (!version?.atLeast(19, 4)) return [];
  const saas =
    new URL(connection.gitlabUrl).hostname.toLowerCase().replace(/\.$/, '') ===
    'gitlab.com';
  const roles = await fetchPaginatedItems<GroupRole>(
    connection,
    saas ? `/groups/${resource.id}/member_roles` : '/member_roles',
    {},
    signal,
    undefined,
    'no-store',
  ).catch(() => {
    signal.throwIfAborted();
    return [];
  });
  return roles.filter((item) => {
    const { id, name, base_access_level, group_id } = item;
    return (
      positive(id) &&
      positive(base_access_level) &&
      typeof name === 'string' &&
      !!name.trim() &&
      (group_id === resource.id ||
        (group_id === null && !saas && version.atLeast(19, 7)))
    );
  });
}

// Bind added and removed permissions to the reviewed definition. Matching IDs
// alone do not detect a custom role that was renamed or gained new permissions.
export function sameRoles(
  before: GroupRole[],
  after: GroupRole[],
  ...rules: (Rule | undefined)[]
) {
  const role = (list: GroupRole[], id: number) =>
    list.find((item) => item.id === id);
  for (const rule of rules) {
    if (!rule) continue;
    for (const field of accessFields)
      for (const item of rule[field] ?? []) {
        if (item.member_role_id == null) continue;
        const old = role(before, item.member_role_id);
        const current = role(after, item.member_role_id);
        if (!old || !current || hashKey([old]) !== hashKey([current]))
          return false;
      }
  }
  return true;
}
