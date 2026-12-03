export { IssueNavAdapter } from './model/issues/issue-nav';
export {
  isResourceId,
  type ProjectResource,
  projectResourceLinks,
} from './model/links/project-resource';
export { resolveProjectTarget } from './model/links/resolve-project-target';
export { MergeRequestNavAdapter } from './model/merge-requests/merge-request-nav';
export { PipelinesNavAdapter } from './model/pipelines/pipelines-nav';
export {
  createPipelinesTabState,
  type PipelinesTabState,
} from './model/pipelines/pipelines-tab-state';
export { isRepositoryNavGroup } from './model/repository-nav-group';
export { ForgeNavAdapter } from './model/tabs/forge-nav';
export { WorkspaceTabState } from './model/tabs/tab-state';
export { type Workspace, WorkspaceVM } from './model/workspace';
export {
  activeWorkspaceTabId,
  dismissWorkspaceTab,
  isForgePullRequestNavItem,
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
