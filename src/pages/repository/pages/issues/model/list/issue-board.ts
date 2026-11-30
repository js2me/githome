import type {
  GitLabIssue,
  IssueFields,
  IssueFilters,
} from '@/shared/api/gitlab/endpoints/issues/contracts';

export type IssueLane = 'open' | 'progress' | 'closed';

export const progressLabel = 'workflow::in progress';

export function issueLaneFilters(
  filters: IssueFilters,
  lane: IssueLane,
  workflow: boolean,
): IssueFilters {
  if (lane === 'closed') return { ...filters, state: 'closed' };
  if (lane === 'progress') {
    const labels = new Set(
      filters.labels
        ?.split(',')
        .map((name) => name.trim())
        .filter(Boolean),
    );
    labels.add(progressLabel);
    return { ...filters, state: 'opened', labels: [...labels].join(',') };
  }
  return {
    ...filters,
    state: 'opened',
    'not[labels]': workflow ? progressLabel : undefined,
  };
}

export function issueLanePatch(
  current: IssueLane,
  next: IssueLane,
  issue: Pick<GitLabIssue, 'labels'>,
  workflow: boolean,
): IssueFields | null {
  if (current === next || (next === 'progress' && !workflow)) return null;
  if (next === 'closed') return { state_event: 'close' };
  const patch: IssueFields =
    current === 'closed' ? { state_event: 'reopen' } : {};
  if (!workflow) return patch;
  if (next === 'progress' && !issue.labels.includes(progressLabel))
    patch.add_labels = progressLabel;
  if (next === 'open' && issue.labels.includes(progressLabel))
    patch.remove_labels = progressLabel;
  return patch;
}
