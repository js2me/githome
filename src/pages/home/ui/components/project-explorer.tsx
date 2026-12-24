import { formatProjectCount } from '@/shared/lib/gitlab/format-project-count';
import { t } from '@/shared/lib/i18n';
import { CodePullRequest, Timeline } from '@/shared/lib/solid/icons';
import { HomeProjectExplorer } from '@/shared/ui/home-dashboard/ui/components/project-explorer';
import { ProjectAvatar } from '@/shared/ui/project-avatar/ui';
import type { ProjectListTab } from '../../model/gitlab-projects-list';
import type { HomePageVM } from '../../model/vm';
export const ProjectExplorer = ({ model }: { model: HomePageVM }) => {
  return (
    <HomeProjectExplorer
      title={t('home.projects')}
      categoryLabel={t('home.projectCategory')}
      category={model.gitlabProjectsList.activeTab}
      tabs={model.tabs.map(({ id, label, count }) => ({
        id,
        label:
          count == null ? label : `${label} · ${formatProjectCount(count)}`,
      }))}
      onCategoryChange={(category) =>
        model.setActiveTab(category as ProjectListTab)
      }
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
            label: t('home.mergeRequestsFor', {
              v1: project.data.path_with_namespace,
            }),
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
            label: t('home.pipelinesFor', {
              v1: project.data.path_with_namespace,
            }),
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
