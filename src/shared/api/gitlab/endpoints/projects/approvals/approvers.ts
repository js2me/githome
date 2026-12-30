import { fetchGitlabJson } from '../../../client';
import { fetchPaginatedItems } from '../../../fetch-paginated-items';
import type { Approver } from '../../merge-requests/approval-rules/contracts';
import {
  member,
  type RawMember,
} from '../../merge-requests/approval-rules/normalize';
import { type ApprovalScope, basePath, changed } from './contracts';

function people(scope: ApprovalScope) {
  // GitLab's group-rule updater filters out inherited or invited members.
  return (
    basePath(scope) + (scope.kind === 'groups' ? '/members' : '/members/all')
  );
}
function active(item: RawMember) {
  return (
    item.state === 'active' &&
    !item.locked &&
    [30, 40, 50].includes(item.access_level ?? 0)
  );
}
const shared = {
  with_shared: true,
  shared_visible_only: true,
  shared_min_access_level: 30,
};

export async function findApprovers(
  scope: ApprovalScope,
  kind: Approver['kind'],
  search: string,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const value = search.trim().replace(/^@/, '');
  if (!value) return [];
  const user = kind === 'user';
  const project = scope.kind === 'projects';
  const path = user
    ? people(scope)
    : project
      ? `${basePath(scope)}/groups`
      : '/groups';
  const list = await fetchGitlabJson<RawMember[]>(scope.connection, path, {
    signal,
    cache: 'no-store',
    query: {
      per_page: 40,
      ...(user ? { query: value } : { search: value, ...(project && shared) }),
    },
  });
  signal.throwIfAborted();
  if (!Array.isArray(list)) throw changed();
  const results = new Map<number, Approver>();
  for (const raw of list) {
    const item = member(raw, kind);
    if (item && (!user || active(raw))) results.set(item.id, item);
  }
  return [...results.values()];
}

export async function checkApprovers(
  scope: ApprovalScope,
  selected: Approver[],
  signal: AbortSignal,
) {
  const users = selected.filter((item) => item.kind === 'user');
  const groups = selected.filter((item) => item.kind === 'group');
  for (let start = 0; start < users.length; start += 100) {
    const batch = users.slice(start, start + 100);
    const rows = await fetchPaginatedItems<RawMember>(
      scope.connection,
      people(scope),
      { user_ids: batch.map((item) => item.id).join(',') },
      signal,
      undefined,
      'no-store',
    );
    for (const item of batch)
      if (
        !rows.some(
          (row) =>
            row.id === item.id && row.username === item.path && active(row),
        )
      )
        throw changed();
  }
  if (!groups.length) return;
  if (scope.kind === 'projects') {
    const rows = await fetchPaginatedItems<RawMember>(
      scope.connection,
      `${basePath(scope)}/groups`,
      shared,
      signal,
      undefined,
      'no-store',
    );
    for (const item of groups)
      if (
        !rows.some((row) => row.id === item.id && row.full_path === item.path)
      )
        throw changed();
    return;
  }
  for (const item of groups) {
    signal.throwIfAborted();
    const row = await fetchGitlabJson<RawMember>(
      scope.connection,
      `/groups/${item.id}`,
      {
        signal,
        cache: 'no-store',
        query: { with_projects: false },
      },
    );
    if (row?.id !== item.id || row.full_path !== item.path) throw changed();
  }
}
