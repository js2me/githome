import type {
  GitLabGroupDC,
  GitLabProjectDC,
} from '@/shared/api/gitlab/data-contracts';
import { getLocale, t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';

const visibilityLabels = {
  private: 'group.visibilityPrivate',
  internal: 'group.visibilityInternal',
  public: 'group.visibilityPublic',
} as const;
export const GroupTreeDetails = function GroupTreeDetails(_props: {
  item: GitLabGroupDC | GitLabProjectDC;
}) {
  const project = derived(() =>
    'path_with_namespace' in _props.item ? _props.item : undefined,
  );
  const description = derived(() => _props.item.description?.trim());
  const branch = derived(() => project.value?.default_branch?.trim());
  const activityAt = derived(() => project.value?.last_activity_at);
  const activityDate = derived(() =>
    activityAt.value ? new Date(activityAt.value) : undefined,
  );
  const visibility = derived(
    () => _props.item.visibility && visibilityLabels[_props.item.visibility],
  );
  const locale = derived(() => getLocale());
  const empty = <span aria-hidden="true">—</span>;
  return (
    <>
      <span
        class="group-tree-detail group-tree-description"
        title={description.value}
      >
        {description.value && (
          <span class="sr-only">{t('group.description')} </span>
        )}
        {description.value || empty}
      </span>
      <span
        class="group-tree-detail group-tree-default-branch"
        title={branch.value}
      >
        {branch.value && (
          <span class="sr-only">{t('analytics.defaultBranch')} </span>
        )}
        {branch.value || empty}
      </span>
      <span class="group-tree-detail group-tree-last-activity">
        {activityAt.value &&
        activityDate.value &&
        Number.isFinite(activityDate.value.getTime()) ? (
          <time
            dateTime={activityAt.value}
            title={activityDate.value.toLocaleString(locale.value)}
          >
            <span class="sr-only">{t('group.lastActivity')} </span>
            {activityDate.value.toLocaleDateString(locale.value, {
              dateStyle: 'medium',
            })}
          </time>
        ) : (
          empty
        )}
      </span>
      <span class="group-tree-detail group-tree-visibility">
        {visibility.value ? (
          <>
            <span class="sr-only">{t('group.visibility')} </span>
            {t(visibility.value)}
          </>
        ) : (
          empty
        )}
      </span>
    </>
  );
};
