import type { GitLabUserDC } from '../../data-contracts';

export type IssueState = 'opened' | 'closed';
export type IssueType = 'issue' | 'incident' | 'test_case' | 'task';

export interface IssueMilestone {
  id: number;
  title: string;
}

export interface IssueTimeStats {
  time_estimate: number;
  total_time_spent: number;
  human_time_estimate: string | null;
  human_total_time_spent: string | null;
}

export interface GitLabIssue {
  id: number;
  iid: number;
  project_id: number;
  title: string;
  description: string | null;
  state: IssueState;
  issue_type?: IssueType;
  author: GitLabUserDC;
  assignees: GitLabUserDC[];
  labels: string[];
  confidential: boolean;
  discussion_locked?: boolean | null;
  subscribed?: boolean;
  milestone: IssueMilestone | null;
  due_date: string | null;
  weight?: number | null;
  created_at: string;
  updated_at: string;
  user_notes_count: number;
  upvotes?: number;
  downvotes?: number;
  web_url: string;
  time_stats?: IssueTimeStats;
  user?: { can_edit?: boolean };
}

export interface IssueFields {
  title?: string;
  description?: string;
  assignee_id?: number;
  assignee_ids?: number[];
  labels?: string;
  add_labels?: string;
  remove_labels?: string;
  milestone_id?: number;
  due_date?: string;
  confidential?: boolean;
  discussion_locked?: boolean;
  weight?: number | null;
  issue_type?: IssueType;
  state_event?: 'close' | 'reopen';
}

export interface IssueFilters {
  issue_type?: IssueType;
  state: IssueState | 'all';
  'not[labels]'?: string;
  search?: string;
  labels?: string;
  assignee_username?: string;
  author_username?: string;
  milestone?: string;
  order_by: 'created_at' | 'updated_at' | 'due_date';
  sort: 'asc' | 'desc';
}

export interface IssueTarget {
  projectId: number;
  issueIid: number;
}

export type IssueLinkType = 'relates_to' | 'blocks' | 'is_blocked_by';
export type LinkedIssue = GitLabIssue & {
  issue_link_id: number;
  link_type: IssueLinkType;
};
export interface IssueAward {
  id: number;
  name: string;
  user: GitLabUserDC;
}
