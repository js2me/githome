import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';

export const mergeReadinessStatuses = [
  'ci',
  'approval',
  'ready',
  'other',
] as const;

export type MergeReadiness = (typeof mergeReadinessStatuses)[number];

type MergeStatusSource = Pick<
  GitLabMergeRequestDC,
  | 'state'
  | 'draft'
  | 'work_in_progress'
  | 'has_conflicts'
  | 'detailed_merge_status'
>;

// detailed_merge_status reports the primary GitLab check, not every blocker.
export function mergeReadinessOf(request: MergeStatusSource): MergeReadiness {
  if (
    request.state !== 'opened' ||
    request.draft ||
    request.work_in_progress ||
    request.has_conflicts
  ) {
    return 'other';
  }
  switch (request.detailed_merge_status) {
    case 'ci_must_pass':
    case 'ci_still_running':
    case 'security_policy_pipeline_check':
      return 'ci';
    case 'not_approved':
      return 'approval';
    case 'mergeable':
      return 'ready';
    default:
      return 'other';
  }
}

export function summarizeMergeReadiness(
  requests: readonly MergeStatusSource[],
) {
  const counts: Record<MergeReadiness, number> = {
    ci: 0,
    approval: 0,
    ready: 0,
    other: 0,
  };
  for (const request of requests) counts[mergeReadinessOf(request)]++;
  return { total: requests.length, counts };
}
