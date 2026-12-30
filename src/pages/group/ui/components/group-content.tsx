import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { MergeRequestsPage } from '@/pages/repository/pages/merge-requests/ui';
import { visibleProject } from '@/shared/lib/gitlab/projects/visibility';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { GroupPageVM } from '../../model/vm';
import { GroupSearchResults } from './group-search-results';
import { GroupToolbar } from './group-toolbar';
import { GroupTree } from './group-tree';
import { GroupTreeSkeleton } from './group-tree-skeleton';

export function GroupContent() {
  const model = useViewModel(GroupPageVM);
  const hasContents = () =>
    model.overview?.data &&
    (model.overview?.data.subgroups.length > 0 ||
      model.overview?.data.projects.some(visibleProject));

  return (
    <section
      class="group-tree-section"
      aria-labelledby={
        model.showingMergeRequests ? 'mr-list-heading' : 'group-tree-title'
      }
    >
      <GroupToolbar searchable={!!hasContents()} />
      {model.showingMergeRequests ? (
        <Show
          when={model.scopeKey}
          keyed
          fallback={
            <p class="p-4 text-fg-muted text-sm" role="status">
              {t('review.loadingMergeRequests')}
            </p>
          }
        >
          <div class="group-requests">
            <MergeRequestsPage />
          </div>
        </Show>
      ) : model.overview?.isLoading || hasContents() ? (
        <>
          <div class="group-tree-columns" aria-hidden="true">
            <span>{t('group.name')}</span>
            <span class="group-tree-description">{t('group.description')}</span>
            <span class="group-tree-default-branch">
              {t('analytics.defaultBranch')}
            </span>
            <span class="group-tree-last-activity">
              {t('group.lastActivity')}
            </span>
            <span class="group-tree-visibility">{t('group.visibility')}</span>
          </div>
          {model.search.enabled ? (
            <GroupSearchResults />
          ) : model.overview?.isLoading ? (
            <GroupTreeSkeleton />
          ) : model.overview?.data ? (
            <GroupTree contents={model.overview?.data} />
          ) : null}
        </>
      ) : model.overview?.data ? (
        <StatusMessage className="m-4">
          {t(
            model.overview.data.contentsUnavailable
              ? 'group.contentsUnavailable'
              : 'group.thisGroupHasNoSubgroupsOrRepositories',
          )}
        </StatusMessage>
      ) : null}
    </section>
  );
}
