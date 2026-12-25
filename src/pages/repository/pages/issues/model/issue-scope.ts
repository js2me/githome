import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';

export interface IssueScope {
  connection: GitLabConnection;
  projectId: number;
  workspace: Workspace;
}
