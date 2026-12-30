import type { RuleChange } from '@/shared/api/gitlab/endpoints/protection/groups/operations';
import type { GroupRole } from '@/shared/api/gitlab/endpoints/protection/groups/roles';
import type {
  Access,
  Rule,
} from '@/shared/api/gitlab/endpoints/protection/rules';
import {
  accessFields,
  accessKey,
  accessLabels,
} from '@/shared/lib/gitlab/protection/rules';
import { t } from '@/shared/lib/i18n';
import type { PolicySummary } from '../../model/features/access';

export function roleLabel(item: Access, roles: GroupRole[]) {
  if (item.member_role_id != null) {
    const id = item.member_role_id;
    const role = roles.find((role) => role.id === id);
    return role
      ? `${role.name} · #${role.id}`
      : t('protection.customRole', { id });
  }
  switch (accessKey(item)) {
    case 'role-0':
      return t('protection.none');
    case 'role-30':
      return `${t('team.developer')}+`;
    case 'role-40':
      return `${t('team.maintainer')}+`;
    case 'role-60':
      return t('protection.admin');
    default:
      return t('protection.hidden');
  }
}

export function formatGrants(grants: Access[] | undefined, roles: GroupRole[]) {
  return grants?.length
    ? grants.map((grant) => roleLabel(grant, roles)).join(', ')
    : t('protection.implicit');
}

export function groupRuleSummary(
  { draft, original, roles, review }: RuleChange,
  path: string,
): PolicySummary {
  const rows: PolicySummary['rows'] = [];
  const hints = [
    draft ? t('groupRules.intro') : t('groupRules.removeHint', { path }),
  ];
  const add = (label: string, read: (rule: Rule) => string) => {
    const before = original ? read(original) : '—';
    const after = draft ? read(draft) : '—';
    if (before !== after) rows.push({ label, before, after });
  };
  add(t('groupRules.label'), (rule) => rule.name);
  for (const field of accessFields) {
    if ((original ?? draft)?.[field] === undefined) continue;
    add(t(accessLabels[field]), (rule) => formatGrants(rule[field], roles));
  }
  for (const key of [
    'allow_force_push',
    'code_owner_approval_required',
  ] as const) {
    if ((original ?? draft)?.[key] === undefined) continue;
    add(
      t(key === 'allow_force_push' ? 'protection.force' : 'protection.owners'),
      (rule) => t(rule[key] ? 'protection.yes' : 'protection.no'),
    );
  }
  if (review.all) hints.push(t('groupRules.all'));
  if (draft?.allow_force_push && !original?.allow_force_push)
    hints.push(t('groupRules.forceRisk'));
  if (review.related.length) {
    hints.push(
      [
        t('protection.alsoApplies'),
        review.related.map((rule) => rule.name).join(', '),
      ].join(' · '),
    );
    hints.push(t('protection.overlap'));
  }
  return { rows, hints, published: false };
}
