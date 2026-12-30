import type { MergeRequestFilters } from '@/shared/lib/gitlab/merge-request-filters';
import {
  dateFields,
  tokens,
} from '@/shared/lib/gitlab/merge-request-list/advanced';
import { getLocale, t } from '@/shared/lib/i18n';
import { advancedChip, fieldLabels, ruleLabel } from './advanced';

export function mergeRequestChips(filters: MergeRequestFilters) {
  const chips: { name: string; clear: Partial<MergeRequestFilters> }[] = [];
  const {
    reviewer,
    assignee,
    source_branch,
    target_branch,
    milestone,
    labels,
    draft,
    order_by,
    sort,
  } = filters;
  if (reviewer)
    chips.push({
      name: `${t('mrFilters.reviewer')} @${reviewer}`,
      clear: { reviewer: '' },
    });
  for (const person of tokens(assignee))
    chips.push({
      name: `${t('review.assignee')} @${person}`,
      clear: {
        assignee: tokens(assignee)
          .filter((item) => item !== person)
          .join(','),
      },
    });
  if (source_branch)
    chips.push({
      name: `${t('review.mergeSourceBranch')} · ${source_branch}`,
      clear: { source_branch: '' },
    });
  if (target_branch)
    chips.push({
      name: `${t('review.mergeTargetBranch')} · ${target_branch}`,
      clear: { target_branch: '' },
    });
  if (milestone)
    chips.push({
      name: `${t('issues.milestone')} · ${ruleLabel(milestone)}`,
      clear: { milestone: '' },
    });
  for (const label of labels)
    chips.push({
      name: `${t('issues.labels')} · ${ruleLabel(label)}`,
      clear: { labels: labels.filter((value) => value !== label) },
    });
  if (draft)
    chips.push({
      name: t(draft === 'true' ? 'mrFilters.drafts' : 'mrFilters.ready'),
      clear: { draft: '' },
    });
  if (order_by !== 'updated_at' || sort !== 'desc')
    chips.push({
      name: `${t(`mrFilters.${order_by}`)} ${sort === 'asc' ? '↑' : '↓'}`,
      clear: { order_by: 'updated_at', sort: 'desc' },
    });
  for (const key of Object.keys(fieldLabels) as (keyof typeof fieldLabels)[]) {
    const value = filters[key];
    if (!value) continue;
    const parts = [
      'approved_by',
      'approver_ids',
      'not_labels',
      'not_assignee',
    ].includes(key)
      ? tokens(value)
      : [value];
    for (const part of parts)
      chips.push({
        name: advancedChip(key, part),
        clear: { [key]: parts.filter((other) => other !== part).join(',') },
      });
  }
  for (const key of dateFields) {
    const value = filters[key];
    if (!value) continue;
    const [period, boundary] = key.split('_') as [
      'created' | 'updated' | 'merged' | 'deployed',
      'after' | 'before',
    ];
    const date = new Date(value).toLocaleString(getLocale(), {
      dateStyle: 'short',
      timeStyle: 'short',
    });
    chips.push({
      name: `${t(`mrExtra.${period}`)} · ${t(`mrExtra.${boundary}`)} ${date}`,
      clear: { [key]: '' },
    });
  }
  return chips;
}
