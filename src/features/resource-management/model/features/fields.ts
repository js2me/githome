import {
  isPipelineField,
  supportsPipelineField,
} from '@/shared/api/gitlab/endpoints/projects/edits/pipelines';
import type { Resource } from '@/shared/api/gitlab/endpoints/projects/management';

export const projectChecks = [
  'remove_source_branch_after_merge',
  'only_allow_merge_if_pipeline_succeeds',
  'allow_merge_on_skipped_pipeline',
  'merge_pipelines_enabled',
  'merge_trains_enabled',
  'merge_trains_skip_train_allowed',
  'only_allow_merge_if_all_discussions_are_resolved',
  'only_allow_merge_if_all_status_checks_passed',
  'automatic_rebase_enabled',
  'resolve_outdated_diff_discussions',
  'autoclose_referenced_issues',
] as const;

export const accessChecks = [
  'request_access_enabled',
  'emails_enabled',
  'lfs_enabled',
  'mentions_disabled',
  'prevent_forking_outside_group',
  'share_with_group_lock',
] as const;

export const automationChecks = [
  'auto_devops_enabled',
  'group_runners_enabled',
  'shared_runners_enabled',
  'keep_latest_artifact',
  'ci_skip_branch_pipelines_for_mrs',
  'ci_allow_fork_pipelines_to_run_in_parent_project',
  'protect_merge_request_pipelines',
] as const;

export const templates = [
  'merge_commit_template',
  'squash_commit_template',
  'issue_branch_template',
  'merge_requests_template',
  'issues_template',
] as const;

export type ToggleKey = (
  | typeof projectChecks
  | typeof accessChecks
  | typeof automationChecks
)[number];

export function hasToggle(
  resource: Resource,
  key: ToggleKey,
  canEdit?: boolean,
) {
  if (isPipelineField(key))
    return canEdit === true && supportsPipelineField(resource, key);
  return typeof resource[key] === 'boolean';
}
