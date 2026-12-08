import {
  isFilesNavItem,
  isForgePullRequestNavItem,
  isIssueNavItem,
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
