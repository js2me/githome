import type { GitLabMergeRequestDC } from '@/shared/api/gitlab';
import type { NavTreeItem } from '@/shared/lib/navigation/nav-tree';
import { currentPageTabId, isPageTab, type PageTab } from './tabs/page-tab';
import type { Workspace } from './workspace';

export const FORGE_PULL_REQUEST_NAV_KIND = 'forge-pull-request';
export const MERGE_REQUEST_NAV_KIND = 'merge-request';
export const ISSUE_NAV_KIND = 'issue';
export const PIPELINES_NAV_KIND = 'pipelines';
export const FILES_NAV_KIND = 'files';

export type MergeRequestStatus = Pick<
  GitLabMergeRequestDC,
  'state' | 'draft' | 'work_in_progress' | 'detailed_merge_status'
>;

export interface RepositoryTabTarget {
  connectionId: string;
  projectId: number;
}

export interface MergeRequestNavPayload extends RepositoryTabTarget {
  projectPath: string;
  mergeRequestIid: number;
  lastOpenedAt?: number;
  status?: MergeRequestStatus;
}

export type MergeRequestNavItem = NavTreeItem<
  typeof MERGE_REQUEST_NAV_KIND,
  MergeRequestNavPayload
>;
export type PipelinesNavItem = NavTreeItem<
  typeof PIPELINES_NAV_KIND,
  RepositoryTabTarget
>;
export interface IssueTabTarget extends RepositoryTabTarget {
  issueIid: number;
}

export type IssueNavItem = NavTreeItem<typeof ISSUE_NAV_KIND, IssueTabTarget>;
export interface ForgeRepositoryTabTarget {
  connectionId: string;
  owner: string;
  repo: string;
}

export interface ForgePullRequestTarget extends ForgeRepositoryTabTarget {
  number: number;
}
export type ForgePullRequestNavItem = NavTreeItem<
  typeof FORGE_PULL_REQUEST_NAV_KIND,
  ForgePullRequestTarget & { lastOpenedAt?: number }
>;

export const isForgePullRequestNavItem = (
  item: NavTreeItem,
): item is ForgePullRequestNavItem => item.kind === FORGE_PULL_REQUEST_NAV_KIND;

type ForgeFilesNavItem = NavTreeItem<
  typeof FILES_NAV_KIND,
  ForgeRepositoryTabTarget
>;
export type FilesNavItem =
  | NavTreeItem<typeof FILES_NAV_KIND, RepositoryTabTarget>
  | ForgeFilesNavItem;

export type ForgeWorkspaceTab = ForgePullRequestNavItem | ForgeFilesNavItem;

export type WorkspaceTab =
  | PageTab
  | ForgePullRequestNavItem
  | FilesNavItem
  | MergeRequestNavItem
  | PipelinesNavItem
  | IssueNavItem;

export const isIssueNavItem = (item: NavTreeItem): item is IssueNavItem =>
  item.kind === ISSUE_NAV_KIND;

export const isMergeRequestNavItem = (
  item: NavTreeItem,
): item is MergeRequestNavItem => item.kind === MERGE_REQUEST_NAV_KIND;

export const isPipelinesNavItem = (
  item: NavTreeItem,
): item is PipelinesNavItem => item.kind === PIPELINES_NAV_KIND;

export const isFilesNavItem = (item: NavTreeItem): item is FilesNavItem =>
  item.kind === FILES_NAV_KIND;

export const isForgeWorkspaceTab = (
  item: WorkspaceTab,
): item is ForgeWorkspaceTab => 'owner' in item.payload;

export const isWorkspaceTab = (item: NavTreeItem): item is WorkspaceTab =>
  isPageTab(item) ||
  isForgePullRequestNavItem(item) ||
  isFilesNavItem(item) ||
  isMergeRequestNavItem(item) ||
  isPipelinesNavItem(item) ||
  isIssueNavItem(item);

export function selectWorkspaceTab(workspace: Workspace, item: WorkspaceTab) {
  if (item.id !== activeWorkspaceTabId(workspace))
    workspace.navigation.tabState.rememberPosition();
  const { mergeRequests, pipelines, issues, forge, files } =
    workspace.navigation;
  if (isPageTab(item)) {
    if (currentPageTabId(workspace) !== item.id)
      workspace.history.push(item.payload.href);
  } else if (isForgePullRequestNavItem(item)) forge.select(item);
  else if (isFilesNavItem(item)) files.select(item);
  else if (isPipelinesNavItem(item)) pipelines.select(item);
  else if (isIssueNavItem(item)) issues.select(item);
  else mergeRequests.select(item);
}

export function activeWorkspaceTabId(workspace: Workspace) {
  const { pipelines, issues, mergeRequests, forge, files } =
    workspace.navigation;
  return (
    issues.activeItemId ??
    pipelines.activeItemId ??
    mergeRequests.activeItemId ??
    forge.activeItemId ??
    files.activeItemId ??
    currentPageTabId(workspace)
  );
}

export function dismissWorkspaceTab(workspace: Workspace, item: WorkspaceTab) {
  const { pipelines, issues, mergeRequests, forge, files } =
    workspace.navigation;
  if (isPageTab(item))
    closeWorkspaceTab(workspace, item, activeWorkspaceTabId(workspace), () =>
      workspace.navigation.tabState.openHome(item.payload.connectionId),
    );
  else if (isForgePullRequestNavItem(item)) forge.close(item);
  else if (isFilesNavItem(item)) files.close(item);
  else if (isPipelinesNavItem(item)) pipelines.close(item);
  else if (isIssueNavItem(item)) issues.close(item);
  else mergeRequests.close(item);
}

export function closeWorkspaceTab(
  workspace: Workspace,
  item: WorkspaceTab,
  activeItemId: string | null,
  fallback: () => void,
) {
  const { navTree } = workspace.stores;
  const tabs = navTree.items.filter(isWorkspaceTab);
  const index = tabs.findIndex(({ id }) => id === item.id);
  if (index < 0) return;
  navTree.removeItem(item.id);
  if (activeItemId !== item.id) return;
  const next = tabs[index + 1] ?? tabs[index - 1];
  if (next) selectWorkspaceTab(workspace, next);
  else fallback();
}
