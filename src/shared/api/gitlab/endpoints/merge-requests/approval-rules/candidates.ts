import { fetchGitlabJson } from '../../../client';
import { fetchPaginatedItems } from '../../../fetch-paginated-items';
import {
  type Access,
  type Approver,
  changed,
  endpoints,
  type Scope,
} from './contracts';
import { member, type RawMember } from './normalize';

const visibleGroups = {
  with_shared: true,
  shared_visible_only: true,
  shared_min_access_level: 30,
};
function eligible(input: RawMember, access: Access) {
  return (
    input.state === 'active' &&
    !input.locked &&
    [30, 40, 50].includes(input.access_level ?? 0) &&
    (access.allowAuthor || input.id !== access.author)
  );
}

export async function searchApprovers(
  scope: Scope,
  access: Access,
  kind: Approver['kind'],
  search: string,
  signal: AbortSignal,
) {
  const { project } = endpoints(scope);
  const value = search.trim().replace(/^@/, '');
  const users = kind === 'user';
  signal.throwIfAborted();
  const list = await fetchGitlabJson<RawMember[]>(
    scope.connection,
    `${project}/${users ? 'members/all' : 'groups'}`,
    {
      signal,
      cache: 'no-store',
      query: {
        per_page: 30,
        ...(users
          ? { query: value || undefined }
          : { search: value || undefined, ...visibleGroups }),
      },
    },
  );
  signal.throwIfAborted();
  if (!Array.isArray(list)) throw changed();
  const entries = new Map<number, Approver>();
  for (const input of list) {
    const item = member(input, kind);
    if (!item) continue;
    if (users && !eligible(input, access)) continue;
    entries.set(item.id, item);
  }
  return [...entries.values()];
}

export async function verifyMembers(
  scope: Scope,
  access: Access,
  members: Approver[],
  signal: AbortSignal,
) {
  const { project } = endpoints(scope);
  const users = members.filter((item) => item.kind === 'user');
  const groups = members.filter((item) => item.kind === 'group');
  // GitLab filters unknown memberships on write. Recheck each batch so a
  // user who lost access cannot vanish silently from an unrelated edit.
  for (let start = 0; start < users.length; start += 100) {
    const items = users.slice(start, start + 100);
    const list = await fetchPaginatedItems<RawMember>(
      scope.connection,
      `${project}/members/all`,
      { user_ids: items.map((item) => item.id).join(',') },
      signal,
      undefined,
      'no-store',
    );
    for (const item of items) {
      const current = list.find((entry) => entry.id === item.id);
      if (
        !current ||
        current.username !== item.path ||
        !eligible(current, access)
      )
        throw changed();
    }
  }
  if (!groups.length) return;
  const list = await fetchPaginatedItems<RawMember>(
    scope.connection,
    `${project}/groups`,
    visibleGroups,
    signal,
    undefined,
    'no-store',
  );
  for (const item of groups)
    if (
      !list.some(
        (entry) => entry.id === item.id && entry.full_path === item.path,
      )
    )
      throw changed();
}
