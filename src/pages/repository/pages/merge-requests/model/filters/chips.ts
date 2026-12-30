import type { MergeRequestFilters } from '@/shared/lib/gitlab/merge-request-filters';
import { t } from '@/shared/lib/i18n';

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
  if (assignee)
    chips.push({
      name: `${t('review.assignee')} @${assignee}`,
      clear: { assignee: '' },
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
      name: `${t('issues.milestone')} · ${milestone}`,
      clear: { milestone: '' },
    });
  for (const label of labels)
    chips.push({
      name: `${t('issues.labels')} · ${label}`,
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
  return chips;
}
