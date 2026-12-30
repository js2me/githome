import type { Rule } from '@/shared/api/gitlab/endpoints/merge-requests/approval-rules/contracts';
import { t } from '@/shared/lib/i18n';

export function ruleLabel(rule: Rule) {
  const labels: string[] = [];
  if (rule.origin !== 'system') labels.push(t(`approvalRules.${rule.origin}`));
  switch (rule.kind) {
    case 'code_owner':
      labels.push(t('approvalRules.codeOwner'));
      break;
    case 'report_approver':
      labels.push(t('approvalRules.policy'));
      break;
    case 'any_approver':
      labels.push(t('approvalRules.any'));
      break;
    case 'regular':
      break;
    default:
      labels.push(t('approvalRules.system'));
  }
  if (rule.section) labels.push(rule.section);
  if (!rule.required) labels.push(t('approvalRules.optional'));
  else if (rule.approved != null)
    labels.push(
      t(rule.approved ? 'approvalRules.satisfied' : 'approvalRules.pending'),
    );
  return labels.join(' · ');
}
