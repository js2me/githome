export const mergeRequestOrder = [
  'updated_at',
  'created_at',
  'merged_at',
  'title',
  'popularity',
  'milestone_due',
  'label_priority',
  'priority',
] as const;

export interface MergeRequestFilters {
  assignee: string;
  reviewer: string;
  labels: string[];
  source_branch: string;
  target_branch: string;
  milestone: string;
  draft: '' | 'true' | 'false';
  order_by: (typeof mergeRequestOrder)[number];
  sort: 'asc' | 'desc';
}

const text = (value: unknown) =>
  typeof value === 'string' ? value.trim() : '';

export function readMergeRequestFilters(
  query: Record<string, unknown> = {},
): MergeRequestFilters {
  const labels = text(query.labels).split(',').map(text).filter(Boolean);
  return {
    assignee: text(query.assignee).replace(/^@/, ''),
    reviewer: text(query.reviewer).replace(/^@/, ''),
    labels: [...new Set(labels)],
    source_branch: text(query.source_branch),
    target_branch: text(query.target_branch),
    milestone: text(query.milestone),
    draft: query.draft === 'true' || query.draft === 'false' ? query.draft : '',
    order_by:
      mergeRequestOrder.find((order) => order === query.order_by) ??
      'updated_at',
    sort: query.sort === 'asc' ? 'asc' : 'desc',
  };
}

// Null removes a condition from the existing list URL without touching the account or tab.
export function mergeRequestFilterQuery(filters: MergeRequestFilters) {
  return {
    assignee: filters.assignee.trim().replace(/^@/, '') || null,
    reviewer: filters.reviewer.trim().replace(/^@/, '') || null,
    labels: filters.labels.join(',') || null,
    source_branch: filters.source_branch.trim() || null,
    target_branch: filters.target_branch.trim() || null,
    milestone: filters.milestone.trim() || null,
    draft: filters.draft || null,
    order_by: filters.order_by === 'updated_at' ? null : filters.order_by,
    sort: filters.sort === 'desc' ? null : filters.sort,
  };
}
