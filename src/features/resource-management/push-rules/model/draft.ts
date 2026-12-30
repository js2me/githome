import {
  type Check,
  canEditField,
  effective,
  type Field,
  fields,
  isPattern,
  type Patch,
  type Pattern,
  type PushReport,
  restricted,
  validField,
} from '@/shared/api/gitlab/endpoints/projects/push-rules/rules';
import { t } from '@/shared/lib/i18n';
import type { PolicySummary } from '../../model/features/access';

export const tabs = ['commits', 'users', 'repository'] as const;
export type Tab = (typeof tabs)[number];
export const groups: Record<Tab, { checks: Check[]; patterns: Pattern[] }> = {
  commits: {
    checks: ['reject_unsigned_commits', 'reject_non_dco_commits'],
    patterns: ['commit_message_regex', 'commit_message_negative_regex'],
  },
  users: {
    checks: [
      'commit_committer_check',
      'commit_committer_name_check',
      'member_check',
    ],
    patterns: ['author_email_regex'],
  },
  repository: {
    checks: ['deny_delete_tag', 'prevent_secrets'],
    patterns: ['branch_name_regex', 'file_name_regex'],
  },
};
export const examples: Record<Pattern, string> = {
  commit_message_regex: '^(feat|fix|docs): ',
  commit_message_negative_regex: '(?i)\\bWIP\\b',
  branch_name_regex: '^(feature|fix)/.+',
  author_email_regex: '@example\\.com$',
  file_name_regex: '\\.(exe|jar)$',
};
export function serverDefault(report: PushReport, key: Field) {
  return !report.rule && restricted.some((item) => item === key);
}
export type Input = boolean | string;
export type Draft = Partial<Record<Field, Input>>;
export function baseline(report: PushReport, key: Field): Input | undefined {
  if (serverDefault(report, key)) return;
  const value = effective(key, report.rule?.values[key]);
  return typeof value === 'boolean' ? value : String(value);
}
export function reviewDraft(report: PushReport, draft: Draft) {
  const patch: Patch = {};
  const invalid: Field[] = [];
  for (const key of fields) {
    const value = draft[key];
    if (value === undefined || value === baseline(report, key)) continue;
    const normalized =
      key === 'max_file_size' &&
      typeof value === 'string' &&
      /^\d+$/.test(value)
        ? Number(value)
        : value;
    if (!validField(key, normalized) || !canEditField(report, key))
      invalid.push(key);
    else if (
      !report.rule ||
      effective(key, report.rule.values[key]) !== normalized
    )
      patch[key] = normalized;
  }
  return { invalid, patch };
}

function display(key: Field, value: unknown) {
  if (isPattern(key)) return value ? `“${String(value)}”` : '—';
  if (key === 'max_file_size')
    return value ? String(value) : t('pushRules.unlimited');
  return t(value ? 'protection.yes' : 'protection.no');
}
export function preview(
  report: PushReport,
  patch: Patch,
  group: boolean,
): PolicySummary {
  const rows: PolicySummary['rows'] = [];
  for (const key of fields) {
    if (!Object.hasOwn(patch, key)) continue;
    rows.push({
      label: t(`pushRules.${key}`),
      before: serverDefault(report, key)
        ? t('management.serverDefault')
        : display(key, report.rule?.values[key]),
      after: display(key, patch[key]),
    });
  }
  return {
    rows,
    hints: [t(group ? 'pushRules.groupImpact' : 'pushRules.impact')],
    published: false,
  };
}
