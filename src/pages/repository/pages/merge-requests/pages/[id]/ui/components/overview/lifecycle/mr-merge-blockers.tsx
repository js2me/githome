import { type MessageKey, t } from '@/shared/lib/i18n';
import { CircleMinusFill, TriangleExclamation } from '@/shared/lib/solid/icons';

const reasons = new Map<string, MessageKey>([
  ['commits_status', 'mergeChecks.commitsStatus'],
  ['ci_must_pass', 'mergeChecks.ciMustPass'],
  ['conflict', 'mergeChecks.conflict'],
  ['discussions_not_resolved', 'mergeChecks.discussionsNotResolved'],
  ['draft_status', 'mergeChecks.draftStatus'],
  ['not_open', 'mergeChecks.notOpen'],
  ['need_rebase', 'mergeChecks.needRebase'],
  ['need_rebase_merge_train', 'mergeChecks.needRebaseMergeTrain'],
  ['not_approved', 'mergeChecks.notApproved'],
  ['merge_request_blocked', 'mergeChecks.mergeRequestBlocked'],
  ['status_checks_must_pass', 'mergeChecks.statusChecksMustPass'],
  ['jira_association_missing', 'mergeChecks.jiraAssociationMissing'],
  ['requested_changes', 'mergeChecks.requestedChanges'],
  ['approvals_syncing', 'mergeChecks.approvalsSyncing'],
  ['locked_paths', 'mergeChecks.lockedPaths'],
  ['locked_lfs_files', 'mergeChecks.lockedLfsFiles'],
  ['security_policy_violations', 'mergeChecks.securityPolicyViolations'],
  ['security_policy_pipeline_check', 'mergeChecks.securityPolicyPipelineCheck'],
  ['merge_time', 'mergeChecks.mergeTime'],
  ['title_regex', 'mergeChecks.titleRegex'],
]);
export function MrMergeBlockers(_props: {
  checks: readonly string[];
  waiting: boolean;
}) {
  return (
    <div class="grid gap-2 rounded-lg border border-orange-500/40 p-3 text-sm">
      <p class="flex items-center gap-2 font-semibold">
        <TriangleExclamation
          className="size-4 shrink-0 text-orange-500"
          aria-hidden="true"
        />
        {_props.waiting
          ? t('review.mergeWaitingForChecks')
          : t('mergeChecks.blocked', {
              count: _props.checks.length,
            })}
      </p>
      <ul class="grid gap-1.5">
        {_props.checks.map((identifier) => (
          <li class="flex items-start gap-2">
            <CircleMinusFill
              className="mt-0.5 size-4 shrink-0 text-orange-500"
              aria-hidden="true"
            />
            <span class="wrap-break-word min-w-0">
              {t(reasons.get(identifier) ?? 'mergeChecks.unknown', {
                identifier,
              })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
