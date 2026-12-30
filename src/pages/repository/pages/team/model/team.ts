import type { GitLabGroupDC } from '@/shared/api/gitlab/data-contracts';
import type {
  GroupMembership,
  ProjectInvitation,
  ProjectMember,
} from '@/shared/api/gitlab/endpoints/members/contracts';
import type { MembershipScope } from '@/shared/api/gitlab/endpoints/members/members';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { type MessageKey, t } from '@/shared/lib/i18n';
export type TeamScope = MembershipScope & {
  connection: GitLabConnection;
  group?: GitLabGroupDC;
};

export type TeamEntry =
  | { kind: 'direct'; member: ProjectMember }
  | { kind: 'indirect'; member: ProjectMember; source?: GroupMembership }
  | { kind: 'invitation'; invitation: ProjectInvitation };

export type EditableEntry =
  | { kind: 'direct'; member: ProjectMember }
  | { kind: 'invitation'; invitation: ProjectInvitation };

export const accessRoles: Readonly<Record<number, MessageKey>> = {
  0: 'team.noAccess',
  5: 'team.minimalAccess',
  10: 'team.guest',
  15: 'team.planner',
  20: 'team.reporter',
  25: 'team.securityManager',
  30: 'team.developer',
  40: 'team.maintainer',
  50: 'team.owner',
};

export const roleName = (level: number) =>
  accessRoles[level] ? t(accessRoles[level]) : t('team.unknownRole', { level });

export const entryName = (entry: TeamEntry) =>
  entry.kind === 'invitation'
    ? entry.invitation.invite_email
    : entry.member.name;

export const entryAccess = (entry: TeamEntry) =>
  entry.kind === 'invitation' ? entry.invitation : entry.member;

export const memberDate = (date?: string | null) => date?.slice(0, 10) ?? '';

export function teamEntries(
  direct: ProjectMember[],
  effective: ProjectMember[],
  sources: GroupMembership[] = [],
): TeamEntry[] {
  const knownAccess = new Map(
    direct.map((member) => [member.id, member.access_level]),
  );
  const entries: TeamEntry[] = direct.map((member) => ({
    kind: 'direct',
    member,
  }));
  for (const source of sources) {
    const { member } = source;
    knownAccess.set(
      member.id,
      Math.max(knownAccess.get(member.id) ?? -1, member.access_level),
    );
    entries.push({ kind: 'indirect', member, source });
  }
  for (const member of effective) {
    // REST only returns the highest effective role. Keep it if GraphQL does
    // not expose that membership source (for example, an inaccessible group).
    if (member.access_level > (knownAccess.get(member.id) ?? -1))
      entries.push({ kind: 'indirect', member });
  }
  return entries;
}

export function editableEntry(
  entry: TeamEntry,
  access: number,
): EditableEntry | null {
  if (access < 40 || entryAccess(entry).access_level > access) return null;
  if (entry.kind === 'invitation') return entry;
  return entry.kind === 'direct'
    ? { kind: 'direct', member: entry.member }
    : null;
}

export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : t('team.requestFailed');
