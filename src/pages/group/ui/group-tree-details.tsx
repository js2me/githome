import { observer } from 'mobx-react-lite';
import type {
  GitLabGroupDC,
  GitLabProjectDC,
} from '@/shared/api/gitlab/data-contracts';
import { getLocale, t } from '@/shared/lib/i18n';

const visibilityLabels = {
  private: 'group.visibilityPrivate',
  internal: 'group.visibilityInternal',
  public: 'group.visibilityPublic',
} as const;

export const GroupTreeDetails = observer(function GroupTreeDetails({
  item,
}: {
  item: GitLabGroupDC | GitLabProjectDC;
}) {
  const project = 'path_with_namespace' in item ? item : undefined;
  const path = 'full_path' in item ? item.full_path : item.path_with_namespace;
  const description = item.description?.trim();
  const branch = project?.default_branch?.trim();
  const activityAt = project?.last_activity_at;
  const activityDate = activityAt ? new Date(activityAt) : undefined;
  const visibility = item.visibility && visibilityLabels[item.visibility];
  const locale = getLocale();
  const empty = <span aria-hidden="true">—</span>;

  return (
    <>
      <span className="group-tree-detail group-tree-path" title={path}>
        <span className="sr-only">{t('group.path')} </span>
        {path}
      </span>
      <span
        className="group-tree-detail group-tree-description"
        title={description}
      >
        {description && (
          <span className="sr-only">{t('group.description')} </span>
        )}
        {description || empty}
      </span>
      <span
        className="group-tree-detail group-tree-default-branch"
        title={branch}
      >
        {branch && (
          <span className="sr-only">{t('analytics.defaultBranch')} </span>
        )}
        {branch || empty}
      </span>
      <span className="group-tree-detail group-tree-last-activity">
        {activityAt &&
        activityDate &&
        Number.isFinite(activityDate.getTime()) ? (
          <time
            dateTime={activityAt}
            title={activityDate.toLocaleString(locale)}
          >
            <span className="sr-only">{t('group.lastActivity')} </span>
            {activityDate.toLocaleDateString(locale, { dateStyle: 'medium' })}
          </time>
        ) : (
          empty
        )}
      </span>
      <span className="group-tree-detail group-tree-visibility">
        {visibility ? (
          <>
            <span className="sr-only">{t('group.visibility')} </span>
            {t(visibility)}
          </>
        ) : (
          empty
        )}
      </span>
    </>
  );
});
