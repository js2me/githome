import { createMemo, Show } from 'solid-js';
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
export const GroupTreeDetails = function GroupTreeDetails(props: {
  item: GitLabGroupDC | GitLabProjectDC;
}) {
  const project = () =>
    'path_with_namespace' in props.item ? props.item : undefined;
  const description = createMemo(() => props.item.description?.trim());
  const branch = createMemo(() => project()?.default_branch?.trim());
  const activity = createMemo(() => {
    const timestamp = project()?.last_activity_at;
    if (!timestamp) return;
    const date = new Date(timestamp);
    if (Number.isFinite(date.getTime())) return { timestamp, date };
  });
  const visibility = () =>
    props.item.visibility && visibilityLabels[props.item.visibility];
  const locale = createMemo(() => getLocale());
  const empty = () => <span aria-hidden="true">—</span>;
  return (
    <>
      <span
        class="group-tree-detail group-tree-description"
        title={description()}
      >
        {description() && (
          <span class="sr-only">{t('group.description')} </span>
        )}
        {description() || empty()}
      </span>
      <span
        class="group-tree-detail group-tree-default-branch"
        title={branch()}
      >
        {branch() && (
          <span class="sr-only">{t('analytics.defaultBranch')} </span>
        )}
        {branch() || empty()}
      </span>
      <span class="group-tree-detail group-tree-last-activity">
        <Show when={activity()} fallback={empty()}>
          {(last) => (
            <time
              dateTime={last().timestamp}
              title={last().date.toLocaleString(locale())}
            >
              <span class="sr-only">{t('group.lastActivity')} </span>
              {last().date.toLocaleDateString(locale(), {
                dateStyle: 'medium',
              })}
            </time>
          )}
        </Show>
      </span>
      <span class="group-tree-detail group-tree-visibility">
        <Show when={visibility()} fallback={empty()}>
          {(label) => (
            <>
              <span class="sr-only">{t('group.visibility')} </span>
              {t(label())}
            </>
          )}
        </Show>
      </span>
    </>
  );
};
