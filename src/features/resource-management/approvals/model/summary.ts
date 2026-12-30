import type {
  ApprovalChange,
  ApprovalReport,
} from '@/shared/api/gitlab/endpoints/projects/approvals/contracts';
import type { RuleFields } from '@/shared/api/gitlab/endpoints/projects/approvals/rules';
import {
  resetMode,
  switches,
} from '@/shared/api/gitlab/endpoints/projects/approvals/settings';
import { t } from '@/shared/lib/i18n';
import type { PolicySummary } from '../../model/features/access';

type Switch = (typeof switches)[number];
export const enabled = (key: Switch, value: boolean) =>
  key === 'require_reauthentication_to_approve' ? value : !value;

export function branchTitle(item: RuleFields) {
  if (item.mode === 'all') return t('management.allBranches');
  if (item.mode === 'protected') return t('approvalDefaults.protected');
  return item.branches
    .map(
      (branch) =>
        branch.name +
        (branch.inherited ? ` · ${t('approvalRules.project')}` : ''),
    )
    .join(', ');
}
export function approvers(item: RuleFields) {
  return item.any
    ? t('approvalRules.any')
    : item.members
        .map(
          (person) =>
            (person.kind === 'group'
              ? `${t('approvalRules.groups')} · `
              : '@') + person.path,
        )
        .sort()
        .join(', ') || '—';
}
export function preview(
  report: ApprovalReport,
  action: ApprovalChange,
  group: boolean,
): PolicySummary {
  const rows: PolicySummary['rows'] = [];
  const hints: string[] = [];
  const add = (label: string, before: string, after: string) => {
    if (before !== after) rows.push({ label, before, after });
  };
  const state = (key: Switch, value: boolean) =>
    t(enabled(key, value) ? 'protection.yes' : 'protection.no');
  if (action.type === 'settings') {
    const { policy } = report;
    for (const key of switches) {
      const next = action.patch[key];
      if (next != null)
        add(
          t(`approvalDefaults.${key}`),
          state(key, policy[key].value!),
          state(key, next),
        );
    }
    const current = resetMode(policy);
    const next = resetMode(policy, action.patch);
    if (current && next)
      add(
        t('approvalDefaults.push'),
        t(`approvalDefaults.${current}`),
        t(`approvalDefaults.${next}`),
      );
    if (group) hints.push(t('approvalDefaults.groupImpact'));
    if (action.patch.require_reauthentication_to_approve)
      hints.push(t('approvalDefaults.authHint'));
  } else if (action.type !== 'delete') {
    const initial =
      action.type === 'edit'
        ? report.rules?.find((item) => item.id === action.id)
        : undefined;
    const { fields } = action;
    add(t('approvalRules.name'), initial?.name ?? '—', fields.name);
    add(
      t('approvalRules.required'),
      String(initial?.required ?? '—'),
      String(fields.required),
    );
    add(
      t('approvalDefaults.scope'),
      initial ? branchTitle(initial) : '—',
      branchTitle(fields),
    );
    add(
      t('approvalRules.approvers'),
      initial ? approvers(initial) : '—',
      approvers(fields),
    );
    hints.push(
      t(
        group ? 'approvalDefaults.experimental' : 'approvalDefaults.ruleImpact',
      ),
    );
  }
  return { rows, hints, published: false };
}
