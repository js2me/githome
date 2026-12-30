import type { MergeRequestFilters } from '@/shared/lib/gitlab/merge-request-filters';
import {
  type AdvancedField,
  type DateField,
  dateFields,
  periods,
  positiveId,
  presence,
  tokens,
  validApprovals,
} from '@/shared/lib/gitlab/merge-request-list/advanced';
import { type MessageKey, t } from '@/shared/lib/i18n';

export const filterPanels = ['basic', 'more', 'dates', 'exclude'] as const;
export type FilterPanel = (typeof filterPanels)[number];
export interface FilterDraft {
  filters: MergeRequestFilters;
  patch: (update: Partial<MergeRequestFilters>) => void;
}
export const scopeNames = [
  'created_by_me',
  'assigned_to_me',
  'reviews_for_me',
] as const;
export const fieldLabels = {
  reviewer_id: 'mrFilters.reviewer',
  assignee_id: 'review.assignee',
  not_author: 'review.author',
  not_assignee: 'review.assignee',
  not_reviewer: 'mrFilters.reviewer',
  not_milestone: 'issues.milestone',
  not_labels: 'issues.labels',
  not_reaction: 'mrExtra.reaction',
  reaction: 'mrExtra.reaction',
  search_in: 'mrExtra.search_in',
  environment: 'mrExtra.environment',
  approved_by: 'mrExtra.approved_by',
  approver_ids: 'mrExtra.approver_ids',
  merge_user: 'mrExtra.merge_user',
  scope: 'mrExtra.scope',
  source_project_id: 'mrExtra.sourceProject',
  non_archived: 'mrExtra.includeArchived',
} as const satisfies Record<Exclude<AdvancedField, DateField>, MessageKey>;

export function filterPanel(field: AdvancedField): FilterPanel {
  if (field === 'assignee_id' || field === 'reviewer_id') return 'basic';
  if (field.startsWith('not_')) return 'exclude';
  if (dateFields.some((date) => date === field)) return 'dates';
  return 'more';
}

export function validateFilters(
  filters: MergeRequestFilters,
): { panel: FilterPanel; message: MessageKey } | undefined {
  if (!validApprovals(filters.approved_by))
    return { panel: 'more', message: 'mrExtra.approvalError' };
  if (
    !presence(filters.approver_ids?.trim()) &&
    !tokens(filters.approver_ids).every(positiveId)
  )
    return { panel: 'more', message: 'mrExtra.idError' };
  if (
    filters.source_project_id?.trim() &&
    !positiveId(filters.source_project_id.trim())
  )
    return { panel: 'more', message: 'mrExtra.sourceError' };
  for (const period of periods) {
    const start = filters[`${period}_after`];
    const end = filters[`${period}_before`];
    if (start && end && new Date(start) > new Date(end))
      return { panel: 'dates', message: 'mrExtra.dateError' };
  }
}

export function ruleLabel(value: string) {
  const mode = presence(value);
  return mode ? t(`mrExtra.${mode}`) : value;
}

export function advancedChip(name: keyof typeof fieldLabels, value: string) {
  const label = t(fieldLabels[name]);
  if (name === 'non_archived') return label;
  let detail = value;
  if (name === 'scope') {
    const scope = scopeNames.find((scope) => scope === value);
    if (scope) return t(`mrExtra.${scope}`);
  } else if (name === 'search_in') {
    detail = t(
      value === 'description' ? 'mrExtra.description' : 'mrExtra.both',
    );
  } else if (name !== 'environment') {
    detail = ruleLabel(value);
  }
  const title = `${label} · ${detail}`;
  return name.startsWith('not_') ? t('mrExtra.except', { name: title }) : title;
}
