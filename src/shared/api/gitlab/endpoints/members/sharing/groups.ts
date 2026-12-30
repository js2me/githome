import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { fetchPaginatedItems } from '../../../fetch-paginated-items';
import { requestRoles } from '../access-requests';
import type { MembershipScope } from '../members';
import {
  active,
  actorId,
  type Candidate,
  candidate,
  captureAccount,
  changed,
  denied,
  groupAccess,
  readGroup,
  readTarget,
  type ShareGroup,
  sameCandidate,
  submit,
  uncertain,
  validId,
} from './target';

export interface Link extends Candidate {
  level: number;
  expires: string;
  custom?: number;
}
export interface Sharing {
  scope: MembershipScope;
  actor: number;
  item: Candidate;
  access: number;
  minimal: boolean;
  withinHierarchy: boolean;
  links: Link[];
}
export type Change =
  | { type: 'grant'; group: Candidate; level: number; expires: string }
  | { type: 'revoke'; group: Link };

export function validDate(value: string) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}
export function futureDate(value: string) {
  return validDate(value) && value > new Date().toISOString().slice(0, 10);
}

function links(value: unknown) {
  if (!Array.isArray(value)) throw changed();
  const seen = new Set<number>();
  return value.map((data): Link => {
    if (
      !validId(data?.group_id) ||
      !validId(data.group_access_level) ||
      (data.expires_at != null && !validDate(data.expires_at)) ||
      (data.member_role_id != null && !validId(data.member_role_id)) ||
      seen.has(data.group_id)
    )
      throw changed();
    seen.add(data.group_id);
    const item = candidate({
      id: data.group_id,
      name: data.group_name,
      full_path: data.group_full_path,
    });
    return {
      ...item,
      level: data.group_access_level,
      expires: data.expires_at ?? '',
      custom: data.member_role_id ?? undefined,
    };
  });
}

export async function readSharing(
  connection: GitLabConnection,
  scope: MembershipScope,
  signal: AbortSignal,
): Promise<Sharing> {
  const { account, verify } = captureAccount(connection);
  const target =
    'groupId' in scope
      ? { groupId: scope.groupId }
      : { projectId: scope.projectId };
  const actor = await actorId(account, signal);
  const data = await readTarget(account, target, actor, signal);
  signal.throwIfAborted();
  verify();
  return { ...data, scope: target, actor, links: links(data.links) };
}

function eligible(sharing: Sharing, group: Candidate) {
  if ('groupId' in sharing.scope) {
    if (group.id === sharing.scope.groupId || group.path === sharing.item.path)
      return false;
    if (
      sharing.withinHierarchy &&
      sharing.item.path.split('/')[0] !== group.path.split('/')[0]
    )
      return false;
  } else if (sharing.item.path.startsWith(`${group.path}/`)) return false;
  return !sharing.links.some(
    (link) => link.id === group.id || link.path === group.path,
  );
}

export async function findGroups(
  connection: GitLabConnection,
  sharing: Sharing,
  term: string,
  signal: AbortSignal,
) {
  if (sharing.access !== 50) throw denied();
  if (!term.trim()) return [];
  const { scope } = sharing;
  const rows = await fetchPaginatedItems<ShareGroup>(
    connection,
    'projectId' in scope
      ? `/projects/${scope.projectId}/share_locations`
      : '/groups',
    {
      search: term.trim(),
      ...('groupId' in scope && { min_access_level: 10, active: true }),
    },
    signal,
    undefined,
    'no-store',
  );
  return rows
    .filter(active)
    .map(candidate)
    .filter((group) => eligible(sharing, group));
}

const sameLink = (a: Link, b: Link) =>
  sameCandidate(a, b) &&
  a.level === b.level &&
  a.expires === b.expires &&
  a.custom === b.custom;

function matchesGrant(
  sharing: Sharing,
  change: Extract<Change, { type: 'grant' }>,
  result: unknown,
) {
  if (!result || typeof result !== 'object') return false;
  if ('projectId' in sharing.scope) {
    const link = result as Record<string, unknown>;
    return (
      validId(link.id) &&
      link.project_id === sharing.scope.projectId &&
      link.group_id === change.group.id &&
      link.group_access === change.level &&
      (link.expires_at ?? '') === change.expires &&
      link.member_role_id == null
    );
  }
  try {
    const group = result as ShareGroup;
    const link = links(group.shared_with_groups).find(
      (link) => link.id === change.group.id,
    );
    return (
      sameCandidate(sharing.item, candidate(group)) &&
      !!link &&
      sameLink(link, {
        ...change.group,
        level: change.level,
        expires: change.expires,
      })
    );
  } catch {
    return false;
  }
}

export async function changeSharing(
  connection: GitLabConnection,
  sharing: Sharing,
  change: Change,
  signal: AbortSignal,
) {
  if (sharing.access !== 50) throw denied();
  const { account, verify } = captureAccount(connection);
  const { scope, actor } = sharing;
  const group = { ...change.group };
  const check = JSON.stringify([sharing, change]);
  if (change.type === 'grant') {
    if (!eligible(sharing, group)) throw changed();
    if (!requestRoles(sharing).includes(change.level)) throw denied();
    if (change.expires && !futureDate(change.expires))
      throw new LocalizedError('teamLinks.expiration');
  } else if (!sharing.links.some((link) => sameLink(link, change.group)))
    throw changed();

  // Project share_locations also checks the instance's hierarchy restrictions.
  // A group invite requires membership of the invited group. Revocation
  // must remain available even after the inviter has left that group.
  if (change.type === 'grant') {
    if ('projectId' in scope) {
      const available = await findGroups(
        account,
        sharing,
        group.path.split('/').at(-1)!,
        signal,
      );
      if (!available.some((item) => sameCandidate(item, group))) throw denied();
    } else if ((await groupAccess(account, group.id, actor, signal)) < 10)
      throw denied();
  }
  const [latest, source] = await Promise.all([
    readSharing(account, scope, signal),
    readGroup(account, group.id, signal),
  ]);
  signal.throwIfAborted();
  verify();
  if (latest.actor !== actor || latest.access !== 50) throw denied();
  if (
    check !== JSON.stringify([sharing, change]) ||
    !sameCandidate(latest.item, sharing.item) ||
    !sameCandidate(candidate(source), group) ||
    !('full_path' in source)
  )
    throw changed();

  if (change.type === 'revoke') {
    if (!latest.links.some((link) => sameLink(link, change.group)))
      throw changed();
    await submit(account, scope, `/share/${group.id}`, undefined, signal);
    return;
  }
  if (
    !eligible(latest, group) ||
    !active(source) ||
    !requestRoles(latest).includes(change.level)
  )
    throw changed();
  const result = await submit(
    account,
    scope,
    '/share',
    {
      group_id: group.id,
      group_access: change.level,
      expires_at: change.expires || undefined,
    },
    signal,
  );
  if (!matchesGrant(latest, change, result)) throw uncertain();
}
