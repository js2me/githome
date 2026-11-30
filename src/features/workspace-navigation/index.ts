export { IssueNavAdapter } from './model/issues/issue-nav';
export { MergeRequestNavAdapter } from './model/merge-request-nav';
export { PipelinesNavAdapter } from './model/pipelines/pipelines-nav';
export { isRepositoryNavGroup } from './model/repository-nav-group';
export { type Workspace, WorkspaceVM } from './model/workspace';
export {
  activeWorkspaceTabId,
  dismissWorkspaceTab,
  isIssueNavItem,
  isMergeRequestNavItem,
  isPipelinesNavItem,
  isWorkspaceTab,
  type MergeRequestNavItem,
  selectWorkspaceTab,
  type WorkspaceTab,
} from './model/workspace-tab';
export {
  buildWorkspaceTree,
  type WorkspaceBranch,
} from './model/workspace-tree';
