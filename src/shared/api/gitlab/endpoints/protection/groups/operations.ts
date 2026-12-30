import {
  type PatternReview,
  reviewPattern,
  sameReview,
} from '@/shared/lib/gitlab/protection/patterns';
import {
  accessFields,
  samePermissions,
} from '@/shared/lib/gitlab/protection/rules';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { gitlabDelete, gitlabPatch, gitlabPost } from '../../../client';
import { fetchPaginatedItemsByKey } from '../../../fetch-paginated-items';
import type { ToolScope } from '../../administration/tools';
import { isTopGroup } from '../../projects/edits/group';
import { getResource } from '../../projects/management';
import {
  blockedByDeletion,
  getManagementAccess,
} from '../../projects/management-access';
import type { Rule } from '../rules';
import { editableGroupRule, groupRulePayload } from './grants';
import { type GroupRole, groupRoles, positive, sameRoles } from './roles';

export interface RuleChange {
  draft?: Rule;
  original?: Rule;
  roles: GroupRole[];
  review: PatternReview;
}

function base(scope: ToolScope) {
  const group = scope.resource;
  if (
    !isTopGroup(group) ||
    !positive(group.id) ||
    group.archived ||
    group.pending
  )
    throw new LocalizedError('management.changed');
  return `/groups/${group.id}/protected_branches`;
}

export async function listGroupRules(scope: ToolScope): Promise<Rule[]> {
  const path = base(scope);
  const rows = await fetchPaginatedItemsByKey(
    (rule: Rule) => rule.name && JSON.stringify([rule.id, rule.name]),
    scope.connection,
    path,
    {},
    scope.signal,
    undefined,
    'no-store',
  );
  if (
    new Set(rows.map((row) => row.name)).size !== rows.length ||
    new Set(rows.map((row) => row.id)).size !== rows.length ||
    rows.some(
      (row) =>
        !positive(row.id) ||
        typeof row.name !== 'string' ||
        !row.name ||
        row.inherited ||
        typeof row.allow_force_push !== 'boolean' ||
        accessFields.some((field) => {
          const levels = row[field];
          return (
            (field !== 'unprotect_access_levels' || levels !== undefined) &&
            (!Array.isArray(levels) ||
              !levels.every((entry) => entry && typeof entry === 'object'))
          );
        }),
    )
  )
    throw new LocalizedError('gitlab.gitlabReturnedAnInvalidList');
  return rows;
}

async function verifyGroup({ resource, connection, signal }: ToolScope) {
  const current = await getResource(connection, 'groups', resource.id, signal);
  if (
    current.id !== resource.id ||
    current.fullPath !== resource.fullPath ||
    current.pending ||
    current.archived ||
    !isTopGroup(current)
  )
    throw new LocalizedError('management.changed');
  const access = await getManagementAccess(connection, current, signal);
  if (access.edit !== true || blockedByDeletion(access))
    throw new LocalizedError('management.editAccessChanged');
}

export async function applyGroupRule(
  scope: ToolScope,
  change: RuleChange,
  onWrite?: () => void,
) {
  const { draft, original, review, roles } = change;
  const { connection, signal } = scope;
  const path = base(scope);
  const name = original?.name ?? draft?.name;
  if (!name || (original && !editableGroupRule(original, roles)))
    throw new LocalizedError('protection.unsupported');
  const payload = draft ? groupRulePayload(draft, original, roles) : undefined;
  signal.throwIfAborted();
  const [currentRoles] = await Promise.all([
    roles.length ? groupRoles(scope) : Promise.resolve([]),
    verifyGroup(scope),
  ]);
  if (!sameRoles(roles, currentRoles, draft, original))
    throw new LocalizedError('protection.changed');
  const rules = await listGroupRules(scope);
  const existing = rules.find((rule) => rule.name === name);
  if (
    original
      ? !existing ||
        !editableGroupRule(existing, currentRoles) ||
        !samePermissions(existing, original, true)
      : existing
  )
    throw new LocalizedError('protection.changed');
  if (!sameReview(review, reviewPattern(name, rules, [])))
    throw new LocalizedError('protection.impactChanged');
  signal.throwIfAborted();
  const item = `${path}/${encodeURIComponent(name).replaceAll('*', '%2A')}`;
  onWrite?.();
  if (!original) await gitlabPost(connection, path, payload, signal);
  else if (draft) await gitlabPatch(connection, item, payload, signal);
  else await gitlabDelete(connection, item, signal);
}

export function verifiedGroupRule(
  rules: Rule[],
  { original, draft }: RuleChange,
) {
  const name = original?.name ?? draft?.name;
  const saved = rules.find((rule) => rule.name === name);
  if (!draft) return !saved;
  return (
    !!saved &&
    (!original || original.id === saved.id) &&
    samePermissions(draft, saved)
  );
}
