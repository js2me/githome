import { actionBound, computed, observable } from 'mobx';
import { GitlabProjectInfo } from '@/entities/gitlab-projects/model/gitlab-project-info';
import { createConnectionUserIdQuery } from '@/shared/api/gitlab/queries/connection-profile-query';
import {
  createAccountProjectCountQuery,
  createAccountProjectsQuery,
} from '@/shared/api/gitlab/queries/projects';
import { t } from '@/shared/lib/i18n';
import {
  isReadUnavailable,
  isTransportError,
} from '@/shared/lib/query/transport-error';
import type { Globals } from '@/shared/model/globals';
import {
  PROJECT_LIST_TABS,
  PROJECTS_PER_PAGE,
  type ProjectListTab,
} from './project-list-tab';

export interface GitlabProjectsListParams {
  globals: Globals;
  abortSignal: AbortSignal;
}

export class GitlabProjectsList {
  @observable accessor activeTab: ProjectListTab = PROJECT_LIST_TABS[0].id;

  readonly currentUserQuery;
  readonly projectsQuery;
  private readonly countQueries: Record<
    ProjectListTab,
    ReturnType<typeof createAccountProjectCountQuery>
  >;

  constructor(params: GitlabProjectsListParams) {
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
          params: () => ({
            tab: id,
            perPage: 1,
            userId: this.currentUserQuery.data,
          }),
        }),
      ]),
    ) as GitlabProjectsList['countQueries'];

    this.projectsQuery = createAccountProjectsQuery({
      globals: params.globals,
      abortSignal: params.abortSignal,
      params: () => ({
        tab: this.activeTab,
        perPage: PROJECTS_PER_PAGE,
        userId: this.currentUserQuery.data,
      }),
    });
  }

  @computed
  get tabs() {
    return PROJECT_LIST_TABS.map(({ id, labelKey }) => ({
      id,
      label: t(labelKey),
      count: this.countQueries[id].data?.total ?? null,
      isActive: this.activeTab === id,
    }));
  }

  @computed
  get projects(): GitlabProjectInfo[] {
    return (this.projectsQuery.data?.pages ?? [])
      .flatMap((page) => page.items)
      .map((data) => new GitlabProjectInfo(data));
  }

  @computed
  get hasNextPage() {
    return this.projectsQuery.hasNextPage;
  }

  @computed
  get isInitialLoading() {
    return (
      !this.notCached &&
      (this.projectsQuery.isLoading ||
        (this.activeTab === 'contributed' && this.currentUserQuery.isLoading))
    );
  }

  @computed
  get notCached() {
    return (
      !this.projectsQuery.data &&
      (isReadUnavailable(this.projectsQuery) ||
        (this.activeTab === 'contributed' &&
          !this.currentUserQuery.data &&
          isReadUnavailable(this.currentUserQuery)))
    );
  }

  @computed
  get isFetchingNextPage() {
    return this.projectsQuery.isFetchingNextPage;
  }

  @computed
  get isLoading() {
    return this.isInitialLoading || this.isFetchingNextPage;
  }

  @computed
  get errorMessage() {
    const error =
      this.projectsQuery.error ??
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
      !isReadUnavailable(this.projectsQuery)
    );
  }

  @actionBound
  setActiveTab(tab: ProjectListTab) {
    this.activeTab = tab;
  }

  @actionBound
  loadMore() {
    if (!this.canLoadMore) {
      return;
    }

    void this.projectsQuery.fetchNextPage();
  }
}

export type { ProjectListTab };
