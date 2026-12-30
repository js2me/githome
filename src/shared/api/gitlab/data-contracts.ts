import type {
  ReviewDiscussion,
  ReviewFileChange,
  ReviewNote,
  ReviewNoteLinePoint,
  ReviewNotePosition,
} from '../forge/review-contracts';

export type GitLabVisibility = 'private' | 'internal' | 'public';

export interface GitLabProjectDC {
  topics?: string[];
  issue_branch_template?: string | null;
  empty_repo?: boolean;
  lfs_enabled?: boolean;
  archived?: boolean;
  marked_for_deletion_on?: string | null;
  marked_for_deletion_at?: string | null;
  merge_requests_enabled?: boolean;
  merge_requests_template?: string | null;
  autoclose_referenced_issues?: boolean;
  merge_requests_access_level?: string;
  repository_access_level?: string;
  shared_with_groups?: {
    group_id: number;
    group_name: string;
    group_full_path?: string;
    group_access_level: number;
  }[];
  id: number;
  name: string;
  path_with_namespace: string;
  web_url: string;
  ssh_url_to_repo?: string;
  http_url_to_repo?: string;
  mr_default_target_self?: boolean;
  forked_from_project?: {
    id: number;
    path_with_namespace?: string;
    default_branch?: string | null;
  } | null;
  avatar_url?: string | null;
  description?: string | null;
  visibility?: GitLabVisibility;
  last_activity_at?: string | null;
  default_branch?: string | null;
  namespace?: { kind: 'group' | 'user' };
  permissions?: {
    project_access?: {
      access_level?: number | null;
      member_role_id?: number | null;
    } | null;
    group_access?: {
      access_level?: number | null;
      member_role_id?: number | null;
    } | null;
  } | null;
}

export interface GitLabGroupDC {
  id: number;
  name: string;
  full_path: string;
  avatar_url?: string | null;
  archived?: boolean;
  marked_for_deletion_on?: string | null;
  marked_for_deletion_at?: string | null;
  web_url?: string;
  description?: string | null;
  visibility?: GitLabVisibility;
}

export interface GitLabMergeRequestStatus {
  state: string;
  draft?: boolean;
  work_in_progress?: boolean;
  detailed_merge_status?: string;
}

export interface GitLabMergeRequestDC extends GitLabMergeRequestStatus {
  project_id?: number;
  source_project_id?: number | null;
  id: number;
  iid: number;
  title: string;
  title_html?: string | null;
  web_url: string;
  source_branch: string;
  sha?: string;
  target_branch: string;
  updated_at: string;
  created_at?: string;
  merged_at?: string | null;
  closed_at?: string | null;
  description?: string | null;
  labels?: string[];
  merge_status?: string;
  merge_when_pipeline_succeeds?: boolean;
  merge_error?: string | null;
  merge_commit_sha?: string | null;
  squash_commit_sha?: string | null;
  user?: { can_merge?: boolean };
  reviewers?: GitLabUserDC[];
  has_conflicts?: boolean;
  user_notes_count?: number;
  upvotes?: number;
  downvotes?: number;
  changes_count?: string;
  author?: {
    id?: number;
    name?: string;
    username?: string;
    avatar_url?: string | null;
  };
  assignees?: Array<{ id?: number; name?: string; username?: string }>;
  subscribed?: boolean;
  discussion_locked?: boolean | null;
  milestone?: { id: number; title: string } | null;
  force_remove_source_branch?: boolean;
  squash?: boolean;
  allow_collaboration?: boolean;
  merge_after?: string | null;
  lock_version?: number;
  rebase_in_progress?: boolean;
  time_stats?: {
    time_estimate?: number;
    total_time_spent?: number;
    human_time_estimate: string | null;
    human_total_time_spent: string | null;
  };
  diff_refs?: {
    base_sha?: string;
    head_sha?: string;
    start_sha?: string;
  } | null;
  head_pipeline?:
    | (Pick<GitLabPipelineSummaryDC, 'id' | 'status' | 'web_url'> &
        Partial<GitLabPipelineSummaryDC>)
    | null;
}

export interface GitLabPipelineSummaryDC {
  id: number;
  project_id: number;
  status: string;
  source?: string;
  ref: string;
  sha: string;
  web_url: string;
  created_at?: string;
  updated_at?: string;
}

export interface GitLabPipelineDC extends GitLabPipelineSummaryDC {
  iid: number;
  created_at: string;
  updated_at?: string;
  started_at?: string | null;
  finished_at?: string | null;
  duration?: number | null;
  queued_duration?: number | null;
  user?: GitLabPipelineUserDC | null;
}

export interface GitLabPipelineUserDC {
  name?: string | null;
  username?: string | null;
  avatar_url?: string | null;
}

export type GitLabPipelineActionDC = 'play' | 'retry' | 'cancel';
export type GitLabJobActionDC = GitLabPipelineActionDC | 'unschedule';

export interface GitLabPipelineRelationDC
  extends Omit<GitLabPipelineSummaryDC, 'project_id'> {
  project_id?: number;
  project_path?: string;
  name?: string;
  job_name?: string;
  action?: GitLabPipelineActionDC | null;
}

export interface GitLabJobDC {
  id: number;
  name: string;
  stage: string;
  status: string;
  kind?: 'build' | 'trigger' | 'external';
  retried?: boolean;
  action?: GitLabJobActionDC | null;
  manual_confirmation?: string;
  manual?: boolean;
  downstream_pipeline?: GitLabPipelineRelationDC | null;
  needs?: string[];
  scheduling_type?: string;
  allow_failure?: boolean;
  created_at?: string;
  started_at?: string | null;
  finished_at?: string | null;
  duration?: number | null;
  web_url?: string;
  failure_reason?: string | null;
  queued_duration?: number | null;
  runner?: { description?: string | null; name?: string | null } | null;
}

export interface GitLabPipelineGraphMetadataDC {
  jobs: Record<
    number,
    Pick<
      GitLabJobDC,
      | 'action'
      | 'manual_confirmation'
      | 'manual'
      | 'needs'
      | 'scheduling_type'
      | 'downstream_pipeline'
    >
  >;
  graphJobs: GitLabJobDC[];
  stageOrder: string[];
  stageActions: Record<string, 'play' | null>;
  totalJobs?: number;
  upstream: GitLabPipelineRelationDC | null;
}

export interface GitLabPipelineVariableDC {
  key: string;
  value: string;
  variable_type?: 'env_var' | 'file';
}

export type GitLabMergeRequestChangeDC = ReviewFileChange;

export interface GitLabHighlightedDiffLineDC {
  type?: string | null;
  old_line?: number | null;
  new_line?: number | null;
  text?: string | null;
  rich_text?: string | null;
}

export interface GitLabDiffsBatchFileDC {
  a_mode?: string;
  b_mode?: string;
  old_path: string;
  new_path: string;
  diff?: string;
  new_file?: boolean;
  renamed_file?: boolean;
  deleted_file?: boolean;
  too_large?: boolean;
  collapsed?: boolean;
  generated_file?: boolean;
  added_lines?: number;
  removed_lines?: number;
  file_hash?: string;
  highlighted_diff_lines?: GitLabHighlightedDiffLineDC[];
}

export interface GitLabMergeRequestVersionDC {
  id: number;
  head_commit_sha: string;
  base_commit_sha: string;
  start_commit_sha: string;
  created_at: string;
}

export interface GitLabDiffsBatchResponseDC {
  diff_files: GitLabDiffsBatchFileDC[];
  pagination?: { total_pages: number };
}

export type GitLabNotePositionLinePointDC = ReviewNoteLinePoint;
export type GitLabNotePositionDC = ReviewNotePosition;
export type GitLabNoteDC = ReviewNote;
export type GitLabDiscussionDC = ReviewDiscussion;

export interface GitLabMergeRequestDiscussionSummary {
  readonly total: number;
  readonly resolved: number;
}

export interface GitLabProjectLabelDC {
  id: number;
  name: string;
  color: string;
  text_color?: string;
  description?: string | null;
  archived?: boolean;
  is_project_label?: boolean;
}

export interface GitLabUserDC {
  id: number;
  name: string;
  username: string;
  avatar_url?: string | null;
}

export interface GitLabMergeRequestApprovalsDC {
  approvals_required?: number;
  approvals_left?: number;
  approved?: boolean;
  user_can_approve?: boolean;
  user_has_approved?: boolean;
  approved_by?: Array<{
    user: GitLabUserDC;
    approved_at: string;
  }>;
}

export interface GitLabMergeRequestApprovalSummary {
  readonly count: number;
  /** Null when GitLab returns voters without the status of the approval rules. */
  readonly approved: boolean | null;
}

export interface GitLabMergeRequestReviewerDC {
  user: GitLabUserDC;
  state: string;
  created_at: string;
}

export interface GitLabCommitDC {
  parent_ids?: string[];
  id: string;
  short_id: string;
  title: string;
  author_name: string;
  author_email?: string;
  committed_date: string;
  created_at: string;
  message: string;
}

export interface GitLabProjectAnalyticsDC {
  commits: GitLabCommitDC[];
  mergedMergeRequests: GitLabMergeRequestDC[];
}

export interface GitLabBranchDC {
  commit?: GitLabCommitDC;
  can_push?: boolean;
  name: string;
  merged: boolean;
  protected: boolean;
  default: boolean;
}

export interface GitLabRepositoryTreeItemDC {
  id: string;
  name: string;
  type: 'tree' | 'blob';
  path: string;
  mode: string;
}

export interface GitLabSearchBlobDC {
  basename: string;
  data: string;
  path: string;
  filename: string;
  id: string | null;
  ref: string;
  startline: number;
  project_id: number;
  group_id: number | null;
}

export interface GitLabProjectReadmeDC {
  file_name: string;
  file_path: string;
  content: string;
  encoding?: string;
}

export interface GitLabMarkdownUploadDC {
  id: number;
  alt: string;
  url: string;
  full_path: string;
  markdown: string;
}

export interface GitLabApprovalRule {
  id: number;
  name: string;
  eligible_approvers?: GitLabUserDC[];
  approved_by?: GitLabUserDC[];
  approvals_required: number;
}
