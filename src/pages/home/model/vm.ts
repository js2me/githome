import { actionBound, computed } from '@xmob/core';
import type { ViewModelParams } from 'mobx-view-model';
import type { GitlabProjectInfo } from '@/entities/gitlab-projects/model/gitlab-project-info';
import { ReviewInbox } from '@/features/review-inbox';
import {
  type Workspace,
  WorkspaceVM,
} from '@/features/workspace-navigation/model/workspace';
import {
  isMergeRequestNavItem,
  type MergeRequestNavItem,
} from '@/features/workspace-navigation/model/workspace-tab';
import { createFrequentProjectIdsQuery } from '@/shared/api/gitlab/queries/projects';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import { userAnalyticsHref } from '@/shared/lib/navigation/user-profile';
import type { LayoutVM } from '@/widgets/layout/model/vm';
import type { ActivityEntry } from './activity/calendar';
import { ActivityPanelModel } from './activity/panel';
import { createHomeActivityQuery } from './activity/query';
import { readActivitySnapshot } from './activity/snapshot';
import { GitlabGroupsList } from './gitlab-groups-list';
import { GitlabProjectsList } from './gitlab-projects-list';
import { InboxCommandModel } from './inbox-command';
import type { ProjectListTab } from './project-list-tab';

export class HomePageVM extends WorkspaceVM<{}, LayoutVM> {
  readonly gitlabProjectsList: GitlabProjectsList;
  readonly groups: GitlabGroupsList;
  private readonly frequentProjectIds;
  readonly reviewInbox: ReviewInbox;
  readonly command: InboxCommandModel;
  readonly activity;
  readonly activityPanel = new ActivityPanelModel();

  constructor(globals: Workspace, params: ViewModelParams<{}, LayoutVM>) {
    super(globals, params);
    this.groups = new GitlabGroupsList(globals, this.unmountSignal);
    this.gitlabProjectsList = new GitlabProjectsList({
      globals,
      abortSignal: this.unmountSignal,
    });
    this.activity = createHomeActivityQuery(
      () => globals.stores.settings.activeConnection,
      this.unmountSignal,
    );
    this.frequentProjectIds = createFrequentProjectIdsQuery(
      globals,
      this.unmountSignal,
    );
    this.reviewInbox = new ReviewInbox(
      globals,
      this.unmountSignal,
      (projectId) =>
        this.gitlabProjectsList.projects.find(
          ({ data }) => data.id === projectId,
        )?.data.path_with_namespace,
    );
    this.command = new InboxCommandModel(
      globals,
      this.reviewInbox,
      this.unmountSignal,
    );
  }

  @computed
  get activitySnapshot() {
    const connection = this.globals.stores.settings.activeConnection;
    if (
      connection &&
      !this.activity.error &&
      this.activity.data?.partial !== false
    )
      return readActivitySnapshot(connection);
    return undefined;
  }

  @computed
  get recentMergeRequests() {
    const connectionId = this.globals.stores.settings.activeId;
    return this.globals.stores.navTree.items
      .filter(isMergeRequestNavItem)
      .filter((item) => item.payload?.connectionId === connectionId)
      .sort(
        (a, b) => (b.payload.lastOpenedAt ?? 0) - (a.payload.lastOpenedAt ?? 0),
      )
      .slice(0, 5);
  }

  @actionBound
  activityEventHref({ target }: ActivityEntry) {
    const connection = this.globals.stores.settings.activeConnection;
    if (!target || !connection) return;
    const { routes } = this.globals;
    const { projectId } = target;
    const query = accountQuery(connection.id);
    const options = { mergeQuery: false };
    if (target.type === 'MergeRequest') {
      return routes.mergeRequest.createUrl(
        { projectId, mergeRequestIid: target.iid },
        query,
        options,
      );
    }
    if (target.type === 'Issue') {
      return routes.issue.createUrl(
        { projectId, issueIid: target.iid },
        query,
        options,
      );
    }
    return routes.repository.createUrl({ projectId }, query, options);
  }

  @actionBound
  openRecentRequest(item: MergeRequestNavItem) {
    this.globals.navigation.mergeRequests.select(item);
  }

  @computed
  get visibleProjects() {
    const query = this.gitlabProjectsList.filter.text
      .trim()
      .replace(/^\/+|\/+$/g, '')
      .toLowerCase();
    const orderedIds = new Set([
      ...(this.frequentProjectIds.data ?? []),
      ...this.globals.stores.repository.frequentlyUsedProjectIds,
    ]);
    const ranks = new Map(Array.from(orderedIds, (id, index) => [id, index]));
    return this.gitlabProjectsList.projects
      .filter(
        ({ name, data }) =>
          !query ||
          name.toLowerCase().includes(query) ||
          data.path_with_namespace.toLowerCase().includes(query),
      )
      .sort(
        (a, b) =>
          (ranks.get(a.data.id) ?? ranks.size) -
          (ranks.get(b.data.id) ?? ranks.size),
      );
  }

  @computed
  get analyticsHref() {
    const id = this.gitlabProjectsList.currentUserQuery.data;
    return id
      ? userAnalyticsHref(this.connectionId ?? undefined, { id })
      : undefined;
  }

  @computed
  get connectionLabel() {
    return (
      this.globals.stores.settings.activeConnection?.gitlabUrl.trim() ?? ''
    );
  }

  @computed
  get connectionId() {
    return this.globals.stores.settings.activeId;
  }

  @computed
  get isConfigured() {
    return this.globals.stores.settings.isConfigured;
  }

  @computed
  get showProjectsLoading() {
    return this.isConfigured && this.gitlabProjectsList.isInitialLoading;
  }

  @computed
  get showProjectsError() {
    return (
      this.isConfigured &&
      Boolean(this.gitlabProjectsList.errorMessage) &&
      !this.gitlabProjectsList.isInitialLoading
    );
  }

  @computed
  get showProjectsEmpty() {
    return (
      this.isConfigured &&
      !this.gitlabProjectsList.isInitialLoading &&
      !this.gitlabProjectsList.errorMessage &&
      !this.gitlabProjectsList.filter.text.trim() &&
      !this.gitlabProjectsList.topics.length &&
      !this.gitlabProjectsList.hasNextPage &&
      this.gitlabProjectsList.projects.length === 0
    );
  }

  @computed
  get showProjectsList() {
    return (
      this.gitlabProjectsList.projects.length > 0 ||
      (!this.showProjectsLoading &&
        !this.showProjectsEmpty &&
        !this.showProjectsError &&
        !this.gitlabProjectsList.notCached)
    );
  }

  @actionBound
  setActiveTab(tab: ProjectListTab) {
    this.gitlabProjectsList.setActiveTab(tab);
  }

  @computed
  get canLoadMoreProjects() {
    return this.gitlabProjectsList.canLoadMore;
  }

  @computed
  get showProjectsLoadingMore() {
    return this.gitlabProjectsList.isFetchingNextPage;
  }

  @actionBound
  loadMoreProjects() {
    this.gitlabProjectsList.loadMore();
  }

  @actionBound
  openProject(project: GitlabProjectInfo) {
    this.globals.stores.repository.setProject(project.data);
    void this.globals.routes.repository.open(
      {
        projectId: String(project.data.id),
      },
      { mergeQuery: false },
    );
  }

  @actionBound
  openProjectMergeRequests(project: GitlabProjectInfo) {
    this.globals.stores.repository.setProject(project.data);
    void this.globals.routes.mergeRequests.open(
      {
        projectId: String(project.data.id),
      },
      { mergeQuery: false },
    );
  }

  @actionBound
  openProjectPipelines(project: GitlabProjectInfo) {
    this.globals.stores.repository.setProject(project.data);
    void this.globals.routes.pipelines.open(
      {
        projectId: String(project.data.id),
      },
      { mergeQuery: false },
    );
  }
}
