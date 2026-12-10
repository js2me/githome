import {
  isFilesNavItem,
  isForgePullRequestNavItem,
  isForgeWorkspaceTab,
  isIssueNavItem,
  isMergeRequestNavItem,
  isPipelinesNavItem,
  type WorkspaceTab,
} from '@/features/workspace-navigation/model/workspace-tab';
import { t } from '@/shared/lib/i18n';

export function workspaceTabTitle(item: WorkspaceTab) {
  if (isFilesNavItem(item)) return t('common.files');
  if (isForgePullRequestNavItem(item))
    return item.title || `#${item.payload.number}`;
  if (isPipelinesNavItem(item)) return t('pipelines.pipelines');
  if (isIssueNavItem(item))
    return `#${item.payload.issueIid}${item.title ? ` · ${item.title}` : ''}`;
  return item.title || t('common.mergeRequest');
}

export function workspaceRepositoryPath(
  item: WorkspaceTab,
  groupTitle?: string,
) {
  if (isForgeWorkspaceTab(item))
    return `${item.payload.owner}/${item.payload.repo}`;
  if (item.kind === 'page') return '';
  return (
    groupTitle ||
    (isMergeRequestNavItem(item)
      ? item.payload.projectPath
      : `#${item.payload.projectId}`)
  );
}
