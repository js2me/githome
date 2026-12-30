import { validBranchRuleName } from '@/shared/lib/gitlab/protection/patterns';
import {
  accessFields,
  accessKey,
  type Field,
  has,
  sameLevels,
} from '@/shared/lib/gitlab/protection/rules';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { Access, Rule } from '../rules';
import { type GroupRole, positive } from './roles';

export const groupAccessLevels = [0, 30, 40, 60] as const;
export function newGroupRule(): Rule {
  return {
    name: '',
    push_access_levels: [{ access_level: 0 }],
    merge_access_levels: [{ access_level: 40 }],
    unprotect_access_levels: [{ access_level: 40 }],
    allow_force_push: false,
    code_owner_approval_required: false,
  };
}

export function manageableGrant(
  item: Access,
  field: Field,
  roles: GroupRole[],
) {
  if (
    !item ||
    item.user_id != null ||
    item.group_id != null ||
    item.deploy_key_id != null
  )
    return false;
  if (item.member_role_id != null)
    return (
      positive(item.member_role_id) &&
      roles.some((role) => role.id === item.member_role_id)
    );
  return (
    item.member_role_name == null &&
    accessKey(item).startsWith('role-') &&
    groupAccessLevels.some(
      (value) =>
        value === item.access_level &&
        (field !== 'unprotect_access_levels' || value !== 0),
    )
  );
}

function knownLevels(
  levels: Access[],
  field: Field,
  roles: GroupRole[],
  persisted: boolean,
) {
  if (
    !Array.isArray(levels) ||
    !levels.every(
      (item) =>
        manageableGrant(item, field, roles) &&
        (!persisted || positive(item.id)),
    )
  )
    return false;
  if (
    (persisted &&
      new Set(levels.map((item) => item.id)).size !== levels.length) ||
    new Set(levels.map(accessKey)).size !== levels.length
  )
    return false;
  // "No one" and a grant are mutually exclusive in a role picker.
  return (
    levels.length < 2 || !levels.some((item) => accessKey(item) === 'role-0')
  );
}

export function mayRemoveProtection(rule: Rule) {
  const rights = rule.unprotect_access_levels;
  return (
    !rights?.length ||
    rights.some((item) => ['role-30', 'role-40'].includes(accessKey(item)))
  );
}

export function editableGroupRule(rule: Rule, roles: GroupRole[]) {
  if (
    !positive(rule.id) ||
    rule.inherited ||
    !validBranchRuleName(rule.name) ||
    typeof rule.allow_force_push !== 'boolean' ||
    (rule.code_owner_approval_required !== undefined &&
      typeof rule.code_owner_approval_required !== 'boolean')
  )
    return false;
  for (const field of accessFields) {
    const levels = rule[field];
    if (field === 'unprotect_access_levels' && levels === undefined) continue;
    if (!levels || !knownLevels(levels, field, roles, true)) return false;
  }
  return mayRemoveProtection(rule);
}

function grant(item: Access) {
  return item.member_role_id != null
    ? { member_role_id: item.member_role_id }
    : { access_level: item.access_level };
}

// Group rules only accept roles. Sending a project grant, an unknown custom
// role, or a whole replacement array could widen permissions.
export function groupRulePayload(
  draft: Rule,
  original: Rule | undefined,
  roles: GroupRole[],
) {
  if (
    !validBranchRuleName(draft.name) ||
    draft.inherited ||
    (original &&
      (!editableGroupRule(original, roles) ||
        draft.id !== original.id ||
        draft.name !== original.name))
  )
    throw new LocalizedError('protection.changed');
  const payload: Record<string, unknown> = {};
  if (!original) payload.name = draft.name;
  for (const key of [
    'allow_force_push',
    'code_owner_approval_required',
  ] as const) {
    if (original && draft[key] === original[key]) continue;
    if (
      typeof draft[key] !== 'boolean' ||
      (original && typeof original[key] !== 'boolean')
    )
      throw new LocalizedError('protection.unsupported');
    payload[key] = draft[key];
  }
  for (const field of accessFields) {
    const prior = original?.[field];
    const selected = draft[field];
    if (original && sameLevels(prior, selected)) continue;
    if (
      (original && !prior) ||
      !selected?.length ||
      !knownLevels(selected, field, roles, false)
    )
      throw new LocalizedError('protection.unsupported');
    if (field === 'unprotect_access_levels' && !mayRemoveProtection(draft))
      throw new LocalizedError('protection.lockout');
    const remove = (prior ?? [])
      .filter((item) => !has(selected, item))
      .map((item) => ({ id: item.id, _destroy: true }));
    const add = selected.filter((item) => !has(prior ?? [], item)).map(grant);
    payload[`allowed_to_${field.replace('_access_levels', '')}`] = [
      ...remove,
      ...add,
    ];
  }
  if (!Object.keys(payload).length)
    throw new LocalizedError('management.unchanged');
  return payload;
}
