import { actionBound, computed } from '@xmob/core';
import { GitlabProjectInfo } from '@/entities/gitlab-projects/model/gitlab-project-info';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import {
  knownTopics,
  topicFilter,
  topicKey,
} from '@/shared/api/gitlab/endpoints/projects/topics/names';
import { createConnectionUserIdQuery } from '@/shared/api/gitlab/queries/connection-profile-query';
import {
  createAccountProjectCountQuery,
  createAccountProjectsQuery,
} from '@/shared/api/gitlab/queries/projects';
import { visibleProject } from '@/shared/lib/gitlab/projects/visibility';
import { t } from '@/shared/lib/i18n';
import {
  isReadUnavailable,
  isTransportError,
} from '@/shared/lib/query/transport-error';
import { DirectoryFilter } from './directory-filter';
import {
  PROJECT_LIST_TABS,
  PROJECTS_PER_PAGE,
  type ProjectListTab,
} from './project-list-tab';

export interface GitlabProjectsListParams {
  globals: Workspace;
  abortSignal: AbortSignal;
}

export class GitlabProjectsList {
  readonly filter;
  private readonly searchQuery;
  @computed get topics() {
    const provider =
      this.params.globals.stores.settings.activeConnection?.provider;
    return this.filter.active && (!provider || provider === 'gitlab')
      ? topicFilter(this.params.globals.query.data.projectTopic)
      : [];
  }

  @actionBound setTopics(names: string[]) {
    this.filter.apply({ projectTopic: names.join(',') || null });
  }
  @computed get activeTab(): ProjectListTab {
    return (
      PROJECT_LIST_TABS.find(
        ({ id }) => id === this.params.globals.query.data.projectTab,
      )?.id ?? PROJECT_LIST_TABS[0].id
    );
  }

  readonly currentUserQuery;
  readonly projectsQuery;
  private readonly countQueries: Record<
    ProjectListTab,
    ReturnType<typeof createAccountProjectCountQuery>
  >;

  constructor(private readonly params: GitlabProjectsListParams) {
    this.filter = new DirectoryFilter(
      params.globals,
      'projects',
      params.abortSignal,
    );
    this.currentUserQuery = createConnectionUserIdQuery(
      () => params.globals.stores.settings.activeConnection,
      params.abortSignal,
    );

    this.countQueries = Object.fromEntries(
      PROJECT_LIST_TABS.map(({ id }) => [
        id,
        createAccountProjectCountQuery({
          globals: params.globals,
          abortSignal: params.abortSignal,
          params: () =>
            id === 'accessible'
              ? false
              : {
                  tab: id,
                  perPage: 1,
                  topic: this.topics.join(','),
                  userId: this.currentUserQuery.data,
                },
        }),
      ]),
    ) as GitlabProjectsList['countQueries'];

    const scope = () => ({
      tab: this.activeTab,
      perPage: PROJECTS_PER_PAGE,
      topic: this.topics.join(','),
      userId: this.currentUserQuery.data,
    });
    this.projectsQuery = createAccountProjectsQuery({
      ...params,
      params: () =>
        this.activeTab === 'accessible' &&
        (!this.filter.active || this.filter.search)
          ? false
          : scope(),
    });
    this.searchQuery = createAccountProjectsQuery({
      ...params,
      params: () =>
        this.serverSearch ? { ...scope(), search: this.filter.search } : false,
    });
  }

  @computed get serverSearch() {
    return (
      this.filter.active &&
      this.activeTab !== 'contributed' &&
      !!this.filter.search
    );
  }

  private get result() {
    return this.serverSearch ? this.searchQuery : this.projectsQuery;
  }

  getTabCount(id: ProjectListTab) {
    if (this.topics.length && id === 'contributed') return;
    return this.countQueries[id].data?.total;
  }

  @computed
  get projects(): GitlabProjectInfo[] {
    const items = new Map<number, GitlabProjectInfo>();
    // contributed_projects does not accept topic filters.
    const selected =
      this.activeTab === 'contributed' ? this.topics.map(topicKey) : [];
    const pages = this.projectsQuery.data?.pages ?? [];
    // Keep immediate local matches while fetching further matches from GitLab.
    const matches =
      this.serverSearch && !this.filter.pending
        ? (this.searchQuery.data?.pages ?? [])
        : [];
    for (const page of [...pages, ...matches]) {
      for (const data of page.items) {
        if (selected.length) {
          const topics = knownTopics(data.topics)
            ? data.topics.map(topicKey)
            : [];
          if (!selected.every((topic) => topics.includes(topic))) continue;
        }
        if (this.activeTab === 'inactive' || visibleProject(data))
          items.set(data.id, new GitlabProjectInfo(data));
      }
    }
    return [...items.values()];
  }

  @computed
  get hasNextPage() {
    return this.result.hasNextPage;
  }

  @computed
  get isInitialLoading() {
    return (
      !this.notCached &&
      ((this.serverSearch &&
        !this.projects.length &&
        this.searchQuery.isLoading) ||
        (!this.serverSearch && this.projectsQuery.isLoading) ||
        (this.activeTab === 'contributed' && this.currentUserQuery.isLoading))
    );
  }

  @computed
  get notCached() {
    return (
      !this.projectsQuery.data &&
      !this.result.data &&
      (isReadUnavailable(this.result) ||
        (this.activeTab === 'contributed' &&
          !this.currentUserQuery.data &&
          isReadUnavailable(this.currentUserQuery)))
    );
  }

  @computed
  get isFetchingNextPage() {
    return (
      this.result.isFetchingNextPage ||
      (this.serverSearch &&
        this.searchQuery.isLoading &&
        !this.notCached &&
        !this.isInitialLoading) ||
      (this.filter.active &&
        this.activeTab !== 'contributed' &&
        this.filter.pending)
    );
  }

  @computed
  get isLoading() {
    return this.isInitialLoading || this.isFetchingNextPage;
  }

  @computed
  get errorMessage() {
    const error =
      this.result.error ??
      (this.activeTab === 'contributed' && this.currentUserQuery.error);
    if (!error || isTransportError(error)) {
      return null;
    }

    return error instanceof Error
      ? error.message
      : t('home.couldNotLoadProjects');
  }

  @computed
  get canLoadMore() {
    return (
      this.hasNextPage &&
      !this.isInitialLoading &&
      !this.isFetchingNextPage &&
      !isReadUnavailable(this.result)
    );
  }

  @actionBound
  setActiveTab(tab: ProjectListTab) {
    this.filter.apply({
      projectTab: tab === PROJECT_LIST_TABS[0].id ? null : tab,
    });
  }

  @actionBound
  loadMore() {
    if (!this.canLoadMore) {
      return;
    }

    void this.result.fetchNextPage();
  }
}
