import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { TopicFilter } from '@/features/resource-management/topics/filter/ui';
import { TopicSelection } from '@/features/resource-management/topics/selection/ui';
import { ResourceManagement } from '@/features/resource-management/ui';
import { knownTopics } from '@/shared/api/gitlab/endpoints/projects/topics/names';
import type { GroupScope } from '@/shared/api/gitlab/queries/groups';
import { formatProjectCount } from '@/shared/lib/gitlab/format-project-count';
import { t } from '@/shared/lib/i18n';
import { CodePullRequest, Folders, Timeline } from '@/shared/lib/solid/icons';
import { GroupAvatar } from '@/shared/ui/group-avatar/ui';
import { HomeProjectExplorer } from '@/shared/ui/home-dashboard/ui/components/project-explorer';
import { ProjectAvatar } from '@/shared/ui/project-avatar/ui';
import { groupTabs, isGroupScope } from '../../model/gitlab-groups-list';
import {
  PROJECT_LIST_TABS,
  type ProjectListTab,
} from '../../model/project-list-tab';
import { HomePageVM } from '../../model/vm';
export const ProjectExplorer = () => {
  const model = useViewModel(HomePageVM);

  const directory = model.groups;
  const projects = model.gitlabProjectsList;
  const groups = () => directory.filter.active;
  const filter = () => (groups() ? directory.filter : projects.filter);
  const gitlab = () => {
    const connection = model.globals.stores.settings.activeConnection;
    return (
      !groups() &&
      (!connection?.provider || connection.provider === 'gitlab') &&
      connection
    );
  };
  return (
    <HomeProjectExplorer<ProjectListTab | GroupScope>
      groups={groups()}
      onChangeDirectory={(active) =>
        directory.filter.show(active ? 'groups' : 'projects')
      }
      searchAll={
        !groups() && projects.activeTab !== 'accessible'
          ? () => projects.setActiveTab('accessible')
          : undefined
      }
      headerAction={<ResourceManagement />}
      title={t(groups() ? 'home.groups' : 'home.projects')}
      categoryLabel={t(
        groups() ? 'home.groupCategory' : 'home.projectCategory',
      )}
      category={groups() ? directory.scope : model.gitlabProjectsList.activeTab}
      tabs={groups() ? groupTabs : PROJECT_LIST_TABS}
      tabCount={(id) =>
        isGroupScope(id)
          ? null
          : formatProjectCount(model.gitlabProjectsList.getTabCount(id))
      }
      onCategoryChange={(id) =>
        isGroupScope(id) ? directory.apply(id) : model.setActiveTab(id)
      }
      filterLabel={t(
        groups() ? 'management.groupSearch' : 'workbench.filterProjects',
      )}
      filter={filter().text}
      filterAction={
        <Show when={gitlab()} keyed>
          {(connection) => (
            <TopicFilter
              connection={connection}
              topics={projects.topics}
              apply={projects.setTopics}
            />
          )}
        </Show>
      }
      selectedFilters={
        <Show when={gitlab()} keyed>
          {(connection) => (
            <TopicSelection
              server={connection.gitlabUrl}
              topics={projects.topics}
              apply={projects.setTopics}
            />
          )}
        </Show>
      }
      onFilterChange={filter().input}
      loading={groups() ? directory.loading : model.showProjectsLoading}
      loadingMore={
        groups() ? directory.loadingMore : model.showProjectsLoadingMore
      }
      error={
        groups()
          ? directory.error
          : model.showProjectsError && model.gitlabProjectsList.errorMessage
      }
      empty={
        groups()
          ? undefined
          : model.gitlabProjectsList.notCached
            ? t('connection.notSaved')
            : model.showProjectsEmpty
              ? t('home.noProjectsFor', {
                  connection: model.connectionLabel,
                })
              : undefined
      }
      noMatches={t(groups() ? 'home.noGroups' : 'workbench.noMatchingProjects')}
      showList={
        groups()
          ? !directory.loading &&
            (!directory.error || directory.groups.length > 0)
          : model.showProjectsList
      }
      canLoadMore={groups() ? directory.canLoadMore : model.canLoadMoreProjects}
      loadMore={groups() ? directory.loadMore : model.loadMoreProjects}
      projects={
        groups()
          ? directory.groups.map((group) => ({
              id: group.id,
              name: group.name,
              path: group.full_path,
              archived: group.archived,
              pending: !!(
                group.marked_for_deletion_on || group.marked_for_deletion_at
              ),
              href: model.globals.routes.group.createUrl(
                { groupPath: group.full_path },
                undefined,
                false,
              ),
              open: () => directory.open(group),
              avatar: (
                <span class="home-group-avatar">
                  <GroupAvatar
                    group={group}
                    className="size-6 rounded-md object-cover"
                  >
                    <Folders className="size-4" aria-hidden="true" />
                  </GroupAvatar>
                </span>
              ),
              actions: [],
            }))
          : model.visibleProjects.map((project) => ({
              id: project.data.id,
              name: project.name,
              archived: project.data.archived,
              pending: !!(
                project.data.marked_for_deletion_on ||
                project.data.marked_for_deletion_at
              ),
              path: project.data.path_with_namespace,
              topics: knownTopics(project.data.topics)
                ? project.data.topics
                : undefined,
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
                  icon: (
                    <CodePullRequest className="size-4" aria-hidden="true" />
                  ),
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
            }))
      }
    />
  );
};
