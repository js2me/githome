import type {
  Access,
  Rule,
} from '@/shared/api/gitlab/endpoints/protection/rules';
import { matchesRefPattern } from '@/shared/lib/gitlab/ref-pattern';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';

const roles = new Map([
  [0, ['No access', 'No one']],
  [30, ['Developers + Maintainers', 'Developers']],
  [40, ['Maintainers']],
  [60, ['Administrators', 'Admins']],
]);
const positive = (id?: number | null): id is number =>
  id != null && Number.isSafeInteger(id) && id > 0;

export function accessKey(a: Access) {
  if (positive(a.user_id)) return `user-${a.user_id}`;
  if (positive(a.group_id)) return `group-${a.group_id}`;
  if (positive(a.deploy_key_id)) return `key-${a.deploy_key_id}`;
  if (positive(a.member_role_id)) return `custom-${a.member_role_id}`;
  // GitLab masks inaccessible groups and keys with a null id. Their fallback
  // access_level must never turn into a role grant, even when it is 40.
  const description = a.access_level_description;
  const labels = roles.get(a.access_level ?? -1);
  if (labels && (!description || labels.includes(description)))
    return `role-${a.access_level}`;
  return `other-${JSON.stringify([a.id, a.access_level, description])}`;
}
export const has = (levels: Access[], a: Access) =>
  levels.some((x) => accessKey(x) === accessKey(a));
export const granted = (levels: Access[]) =>
  levels.filter((x) => accessKey(x) !== 'role-0');
export function toggle(levels: Access[], a: Access, unprotect = false) {
  const others = granted(levels).filter((x) => accessKey(x) !== accessKey(a));
  if (has(levels, a))
    return others.length || unprotect ? others : [{ access_level: 0 }];
  return [...others, a];
}
export function availableBranches(
  branches: { name: string }[],
  rules: Rule[],
  search: string,
) {
  const used = new Set(rules.map((r) => r.name));
  return branches
    .map((b) => b.name)
    .filter(
      (name) =>
        !used.has(name) &&
        name.toLowerCase().includes(search.trim().toLowerCase()),
    );
}
export function overlaps(name: string, rules: Rule[]) {
  if (!name) return false;
  if (name.includes('*')) return true;
  return rules.some(
    (rule) => rule.name.includes('*') && matchesRefPattern(name, rule.name),
  );
}
export const accessFields = [
  'merge_access_levels',
  'push_access_levels',
  'unprotect_access_levels',
] as const;
export const accessLabels = {
  merge_access_levels: 'protection.merge',
  push_access_levels: 'protection.push',
  unprotect_access_levels: 'protection.unprotect',
} as const;
export type Field = (typeof accessFields)[number];

export function sameLevels(a?: Access[], b?: Access[], checkIds = false) {
  if (!a || !b) return a === b;
  const signature = (list: Access[]) =>
    JSON.stringify(
      list
        .map((item) =>
          checkIds ? [accessKey(item), item.id] : accessKey(item),
        )
        .sort(),
    );
  return signature(a) === signature(b);
}

export function samePermissions(a: Rule, b: Rule, checkIds = false) {
  return (
    (!checkIds || a.id === b.id) &&
    a.allow_force_push === b.allow_force_push &&
    a.code_owner_approval_required === b.code_owner_approval_required &&
    accessFields.every((field) => sameLevels(a[field], b[field], checkIds))
  );
}

export function validUnprotect(draft: Rule, original?: Rule) {
  const levels = draft.unprotect_access_levels;
  if (sameLevels(levels, original?.unprotect_access_levels)) return true;
  return (
    !!levels?.length &&
    levels.every((a) => accessKey(a) !== 'role-0' && a.deploy_key_id == null)
  );
}

function addition(a: Access, field: Field) {
  if (positive(a.user_id)) return { user_id: a.user_id };
  if (positive(a.group_id)) return { group_id: a.group_id };
  if (positive(a.deploy_key_id) && field === 'push_access_levels')
    return { deploy_key_id: a.deploy_key_id };
  if (accessKey(a).startsWith('role-')) return { access_level: a.access_level };
  throw new LocalizedError('protection.unsupported');
}

export function ruleBody(draft: Rule, original?: Rule) {
  if (
    original?.inherited ||
    draft.inherited ||
    (original && original.name !== draft.name)
  )
    throw new LocalizedError('protection.changed');
  if (!validUnprotect(draft, original))
    throw new LocalizedError('protection.needsUnprotect');
  const body: Record<string, unknown> = {};
  if (!original) body.name = draft.name;
  for (const key of [
    'allow_force_push',
    'code_owner_approval_required',
  ] as const) {
    if (original?.[key] === draft[key]) continue;
    if (
      typeof draft[key] !== 'boolean' ||
      (original && typeof original[key] !== 'boolean')
    )
      throw new LocalizedError('protection.unsupported');
    body[key] = draft[key];
  }
  for (const field of accessFields) {
    const kind = field.replace('_access_levels', '');
    const previous = original?.[field];
    const levels = draft[field];
    if (sameLevels(levels, previous)) continue;
    if (!levels?.length || (original && !previous))
      throw new LocalizedError('protection.unsupported');
    const remove = (previous ?? [])
      .filter((x) => !has(levels, x))
      .map((x) => {
        if (!positive(x.id) || /^(other|custom)-/.test(accessKey(x)))
          throw new LocalizedError('protection.unsupported');
        return { id: x.id, _destroy: true };
      });
    const add = levels
      .filter((x) => !has(previous ?? [], x))
      .map((x) => addition(x, field));
    // Scalar role grants on creation also work on GitLab Free, including
    // combinations with write-enabled deploy keys. PATCH uses grant IDs.
    if (
      !original &&
      add.every((a) => a.access_level != null || a.deploy_key_id != null) &&
      add.filter((a) => a.access_level != null).length === 1
    ) {
      const index = add.findIndex((a) => a.access_level != null);
      body[`${kind}_access_level`] = add.splice(index, 1)[0].access_level;
    }
    if (remove.length || add.length)
      body[`allowed_to_${kind}`] = [...remove, ...add];
  }
  return body;
}
