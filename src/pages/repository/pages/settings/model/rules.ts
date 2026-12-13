import type {
  Access,
  Rule,
} from '@/shared/api/gitlab/endpoints/protection/rules';
import { t } from '@/shared/lib/i18n';

export const accessKey = (a: Access) => {
  if (a.user_id) return `user-${a.user_id}`;
  if (a.group_id) return `group-${a.group_id}`;
  if (a.deploy_key_id) return `key-${a.deploy_key_id}`;
  if (a.member_role_id) return `custom-${a.member_role_id}`;
  return `role-${a.access_level}`;
};
export const has = (levels: Access[], a: Access) =>
  levels.some((x) => accessKey(x) === accessKey(a));
export const granted = (levels: Access[]) =>
  levels.filter((x) => accessKey(x) !== 'role-0');
export function toggle(levels: Access[], a: Access) {
  const others = granted(levels).filter((x) => accessKey(x) !== accessKey(a));
  if (has(levels, a)) return others.length ? others : [{ access_level: 0 }];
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
  return rules.some((rule) => {
    const parts = rule.name.split('*');
    if (parts.length === 1) return false;
    const first = parts.shift() ?? '';
    const last = parts.pop() ?? '';
    if (!name.startsWith(first) || !name.endsWith(last)) return false;
    let cursor = first.length;
    for (const part of parts) {
      const next = name.indexOf(part, cursor);
      if (next < 0) return false;
      cursor = next + part.length;
    }
    return cursor <= name.length - last.length;
  });
}
const fields = ['merge_access_levels', 'push_access_levels'] as const;
export type Field = (typeof fields)[number];
export function samePermissions(a: Rule, b: Rule) {
  return (
    a.allow_force_push === b.allow_force_push &&
    fields.every(
      (field) =>
        a[field].length === b[field].length &&
        a[field].every((x) => has(b[field], x)),
    )
  );
}
export function ruleBody(draft: Rule, original?: Rule) {
  const body: Record<string, unknown> = {};
  if (!original) body.name = draft.name;
  if (original?.allow_force_push !== draft.allow_force_push)
    body.allow_force_push = draft.allow_force_push;
  for (const field of fields) {
    const kind = field === 'merge_access_levels' ? 'merge' : 'push';
    const previous = original?.[field] ?? [];
    const levels = draft[field];
    if (
      !original &&
      levels.length === 1 &&
      accessKey(levels[0]).startsWith('role-') &&
      levels[0].access_level != null
    ) {
      body[`${kind}_access_level`] = levels[0].access_level;
      continue;
    }
    const remove = previous
      .filter((x) => !has(levels, x))
      .map((x) => {
        if (!x.id) throw new Error(t('protection.unsupported'));
        return { id: x.id, _destroy: true };
      });
    const add = levels
      .filter((x) => !has(previous, x))
      .map((x) =>
        x.user_id
          ? { user_id: x.user_id }
          : x.group_id
            ? { group_id: x.group_id }
            : { access_level: x.access_level },
      );
    if (remove.length || add.length)
      body[`allowed_to_${kind}`] = [...remove, ...add];
  }
  return body;
}
