import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { GitOverview } from '@/features/git-overview/ui';
import { ResourceManagement } from '@/features/resource-management/ui';
import { formatProjectCount } from '@/shared/lib/gitlab/format-project-count';
import { t } from '@/shared/lib/i18n';
import { CodePullRequest, Timeline } from '@/shared/lib/solid/icons';
import { HomeProjectExplorer } from '@/shared/ui/home-dashboard/ui/components/project-explorer';
import { ProjectAvatar } from '@/shared/ui/project-avatar/ui';
import { PROJECT_LIST_TABS } from '../../model/project-list-tab';
import { HomePageVM } from '../../model/vm';
export const ProjectExplorer = () => {
  const model = useViewModel(HomePageVM);

  return (
    <HomeProjectExplorer
      headerAction={
        <div class="flex flex-wrap items-center gap-1">
          <Show when={model.connectionId} keyed>
            <GitOverview />
          </Show>
          <ResourceManagement />
        </div>
      }
      title={t('home.projects')}
      categoryLabel={t('home.projectCategory')}
      category={model.gitlabProjectsList.activeTab}
      tabs={PROJECT_LIST_TABS}
      tabCount={(id) =>
        formatProjectCount(model.gitlabProjectsList.getTabCount(id))
      }
      onCategoryChange={model.setActiveTab}
      filterLabel={t('workbench.filterProjects')}
      filter={model.projectFilter}
      onFilterChange={model.setProjectFilter}
      loading={model.showProjectsLoading}
      loadingMore={model.showProjectsLoadingMore}
      error={model.showProjectsError && model.gitlabProjectsList.errorMessage}
      empty={
        model.gitlabProjectsList.notCached
          ? t('connection.notSaved')
          : model.showProjectsEmpty
            ? t('home.noProjectsFor', {
                connection: model.connectionLabel,
              })
            : undefined
      }
      noMatches={t('workbench.noMatchingProjects')}
      showList={model.showProjectsList}
      canLoadMore={model.canLoadMoreProjects}
      loadMore={model.loadMoreProjects}
      projects={model.visibleProjects.map((project) => ({
        id: project.data.id,
        name: project.name,
        path: project.data.path_with_namespace,
        href: model.globals.routes.repository.createUrl(
          {
            projectId: String(project.data.id),
          },
          undefined,
          false,
        ),
        open: () => model.openProject(project),
        avatar: (
          <ProjectAvatar
            className="size-6 shrink-0 rounded-md object-cover"
            id={project.data.id}
            avatarUrl={project.data.avatar_url}
            name={project.name}
          />
        ),
        actions: [
          {
            labelKey: 'home.mergeRequestsFor',
            icon: <CodePullRequest className="size-4" aria-hidden="true" />,
            href: model.globals.routes.mergeRequests.createUrl(
              {
                projectId: String(project.data.id),
              },
              undefined,
              false,
            ),
            open: () => model.openProjectMergeRequests(project),
          },
          {
            labelKey: 'home.pipelinesFor',
            icon: <Timeline className="size-4" aria-hidden="true" />,
            href: model.globals.routes.pipelines.createUrl(
              {
                projectId: String(project.data.id),
              },
              undefined,
              false,
            ),
            open: () => model.openProjectPipelines(project),
          },
        ],
      }))}
    />
  );
};
