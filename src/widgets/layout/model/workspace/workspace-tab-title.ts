import {
  isForgePullRequestNavItem,
  isIssueNavItem,
  isPipelinesNavItem,
  type WorkspaceTab,
} from '@/features/workspace-navigation';
import { t } from '@/shared/lib/i18n';

export function workspaceTabTitle(item: WorkspaceTab) {
  if (isForgePullRequestNavItem(item))
    return item.title || `#${item.payload.number}`;
  if (isPipelinesNavItem(item)) return t('pipelines.pipelines');
  if (isIssueNavItem(item))
    return `#${item.payload.issueIid}${item.title ? ` · ${item.title}` : ''}`;
  return item.title || t('common.mergeRequest');
}
