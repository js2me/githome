import type { GitLabMergeRequestDC } from '@/shared/api/gitlab';

type MergeStatus = Pick<
  GitLabMergeRequestDC,
  | 'draft'
  | 'work_in_progress'
  | 'has_conflicts'
  | 'detailed_merge_status'
  | 'merge_status'
  | 'head_pipeline'
>;

export function mergeActionTone(
  mr: MergeStatus,
  {
    canOpen,
    failedChecks,
    isMerging,
    scheduled,
  }: {
    canOpen: boolean;
    failedChecks: boolean;
    isMerging: boolean;
    scheduled: boolean;
  },
) {
  if (isMerging) return 'merging';
  if (scheduled) return 'scheduled';
  if (mr.has_conflicts) return 'blocked';

  switch (mr.detailed_merge_status) {
    case 'conflict':
    case 'need_rebase':
    case 'merge_request_blocked':
    case 'policies_denied':
    case 'security_policy_violations':
      return 'blocked';
  }

  if (
    failedChecks ||
    mr.draft ||
    mr.work_in_progress ||
    mr.head_pipeline?.status === 'failed' ||
    mr.head_pipeline?.status === 'canceled'
  ) {
    return 'warning';
  }
  if (!canOpen) return 'neutral';

  switch (mr.detailed_merge_status) {
    case 'checking':
    case 'unchecked':
    case 'preparing':
    case 'approvals_syncing':
    case 'ci_still_running':
      return 'waiting';
    case 'ci_must_pass':
    case 'not_approved':
    case 'discussions_not_resolved':
    case 'draft_status':
    case 'requested_changes':
    case 'security_policy_pipeline_check':
    case 'status_checks_must_pass':
      return 'warning';
  }

  if (mr.merge_status === 'cannot_be_merged') return 'blocked';
  if (
    mr.merge_status === 'checking' ||
    mr.merge_status === 'cannot_be_merged_recheck'
  )
    return 'waiting';
  return mr.detailed_merge_status === 'mergeable' ? 'ready' : 'neutral';
}
