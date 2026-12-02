import { actionBound, computed, observable, observableRef } from 'mobx';
import type { ViewModelParams } from 'mobx-view-model';
import { type Workspace, WorkspaceVM } from '@/features/workspace-navigation';
import type {
  GitLabMergeRequestDC,
  GitLabProjectAnalyticsDC,
} from '@/shared/api/gitlab';
import { createProjectAnalyticsQuery } from '@/shared/api/gitlab/queries/analytics';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import { t } from '@/shared/lib/i18n';
import type { RepositoryPageVM } from '../../../model/page-vm';
import {
  activityBuckets,
  filterRequests,
  type Grouping,
  type JiraFilter,
  PERIODS,
  type Period,
  type RequestSort,
  sortRequests,
  summarizeAuthors,
  summarizeRequests,
  toRequestRow,
} from './dashboard';

export const REQUEST_PAGE_SIZE = 10;

export class AnalyticsPageVM extends WorkspaceVM<{}, RepositoryPageVM> {
  @observable accessor period: Period = 90;
  @observable accessor author = '';
  @observable accessor branch = '';
  @observable accessor jira: JiraFilter = 'all';
  @observable accessor search = '';
  @observable accessor grouping: Grouping | null = null;
  @observable accessor sort: RequestSort = 'recent';
  @observable accessor authorMetric: 'count' | 'files' = 'count';
  @observable accessor requestPage = 0;
  @observableRef accessor analyticsProgress: GitLabProjectAnalyticsDC = {
    commits: [],
    mergedMergeRequests: [],
  };
  @observable accessor hasAnalyticsProgress = false;
  @observable accessor analyticsProgressKey: string | null = null;

  private analyticsRequestId = 0;

  readonly analyticsQuery;

  constructor(
    globals: Workspace,
    params: ViewModelParams<{}, RepositoryPageVM>,
  ) {
    super(globals, params);

    this.analyticsQuery = createProjectAnalyticsQuery({
      globals,
      abortSignal: this.unmountSignal,
      params: () => {
        const projectId = this.parentViewModel.projectId;
        if (projectId === null) {
          return false;
        }

        return {
          projectId,
          defaultBranch:
            this.parentViewModel.project?.default_branch?.trim() || null,
          since: this.range.since,
          until: this.range.until,
        };
      },
      onProgress: (progressKey) => {
        const requestId = this.beginAnalyticsProgress(progressKey);
        return (analytics) =>
          this.updateAnalyticsProgress(requestId, analytics);
      },
    });
  }

  @computed
  get range() {
    const end = new Date();
    end.setUTCHours(23, 59, 59, 999);

    const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - (this.period - 1));
    start.setUTCHours(0, 0, 0, 0);

    return {
      start,
      since: start.toISOString(),
      until: end.toISOString(),
    };
  }

  @computed
  private get currentAnalyticsKey() {
    const connection = this.globals.stores.settings.activeConnection;
    const projectId = this.parentViewModel.projectId;
    if (!connection || projectId === null) {
      return null;
    }

    return JSON.stringify([
      ...gitlabConnectionKey(connection),
      projectId,
      this.parentViewModel.project?.default_branch?.trim() || null,
      this.range.since,
      this.range.until,
    ]);
  }

  @computed
  get analytics(): GitLabProjectAnalyticsDC {
    return this.hasAnalyticsProgress &&
      this.analyticsProgressKey === this.currentAnalyticsKey
      ? this.analyticsProgress
      : (this.analyticsQuery.data ?? {
          commits: [],
          mergedMergeRequests: [],
        });
  }

  @computed
  get hasAnalyticsData() {
    return (
      (this.hasAnalyticsProgress &&
        this.analyticsProgressKey === this.currentAnalyticsKey) ||
      this.analyticsQuery.data !== undefined
    );
  }

  @computed
  get rows() {
    const start = this.range.start.getTime();
    const end = Date.parse(this.range.until);
    return this.analytics.mergedMergeRequests
      .map(toRequestRow)
      .filter((row) => row.mergedAt >= start && row.mergedAt <= end);
  }

  @computed
  get filterOptions() {
    return {
      authors: summarizeAuthors(this.rows).sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
      branches: [
        ...new Set(this.rows.map((row) => row.branch).filter(Boolean)),
      ].sort(),
    };
  }

  @computed
  get filteredRows() {
    return filterRequests(this.rows, this);
  }

  @computed
  get hasFilters() {
    return Boolean(
      this.author || this.branch || this.jira !== 'all' || this.search,
    );
  }

  @computed
  get summary() {
    return summarizeRequests(this.filteredRows);
  }

  @computed
  get jiraCoverage() {
    const rows = filterRequests(this.rows, {
      author: this.author,
      branch: this.branch,
      search: this.search,
      jira: 'all',
    });
    const linked = rows.filter((row) => row.jira.length > 0).length;
    return { linked, total: rows.length };
  }

  @computed
  get authorStats() {
    const metric = this.authorMetric;
    return summarizeAuthors(
      filterRequests(this.rows, {
        author: '',
        branch: this.branch,
        search: this.search,
        jira: this.jira,
      }),
    )
      .sort(
        (a, b) =>
          b[metric] - a[metric] ||
          b.count - a.count ||
          a.name.localeCompare(b.name),
      )
      .slice(0, 6);
  }

  @computed
  get activityGrouping(): Grouping {
    return this.grouping ?? (this.period <= 30 ? 'day' : 'week');
  }

  @computed
  get activityBuckets() {
    return activityBuckets(
      this.range.start.getTime(),
      this.period,
      this.activityGrouping,
      this.analytics.commits,
      this.filteredRows,
    );
  }

  @computed
  get requestPageCount() {
    return Math.max(1, Math.ceil(this.filteredRows.length / REQUEST_PAGE_SIZE));
  }

  @computed
  get currentPage() {
    return Math.min(this.requestPage, this.requestPageCount - 1);
  }

  @computed
  get sortedRows() {
    return sortRequests(this.filteredRows, this.sort);
  }

  @computed
  get visibleRows() {
    const start = this.currentPage * REQUEST_PAGE_SIZE;
    return this.sortedRows.slice(start, start + REQUEST_PAGE_SIZE);
  }

  @computed
  get isLoading() {
    return this.analyticsQuery.isLoading || this.analyticsQuery.isFetching;
  }

  @actionBound
  private beginAnalyticsProgress(progressKey: string) {
    this.analyticsRequestId += 1;
    this.analyticsProgress = { commits: [], mergedMergeRequests: [] };
    this.hasAnalyticsProgress = false;
    this.analyticsProgressKey = progressKey;
    return this.analyticsRequestId;
  }

  @actionBound
  private updateAnalyticsProgress(
    requestId: number,
    analytics: GitLabProjectAnalyticsDC,
  ) {
    if (requestId !== this.analyticsRequestId) {
      return;
    }

    this.analyticsProgress = analytics;
    this.hasAnalyticsProgress = true;
  }

  @computed
  get errorMessage() {
    const error = this.analyticsQuery.error;
    return error instanceof Error
      ? error.message
      : error
        ? t('analytics.couldNotLoadRepositoryAnalytics')
        : null;
  }

  @actionBound
  setPeriod(period: Period) {
    if (PERIODS.includes(period) && period !== this.period) {
      this.period = period;
      this.clearFilters();
    }
  }

  @actionBound
  clearFilters() {
    this.author = '';
    this.branch = '';
    this.jira = 'all';
    this.search = '';
    this.requestPage = 0;
  }

  @actionBound
  setAuthor(value: string) {
    this.author = value;
    this.requestPage = 0;
  }

  @actionBound
  setBranch(value: string) {
    this.branch = value;
    this.requestPage = 0;
  }

  @actionBound
  setJira(value: JiraFilter) {
    this.jira = value;
    this.requestPage = 0;
  }

  @actionBound
  setSearch(value: string) {
    this.search = value;
    this.requestPage = 0;
  }

  @actionBound
  setGrouping(value: Grouping) {
    this.grouping = value;
  }

  @actionBound
  setSort(value: RequestSort) {
    this.sort = value;
    this.requestPage = 0;
  }

  @actionBound
  setAuthorMetric(value: 'count' | 'files') {
    this.authorMetric = value;
  }

  @actionBound
  setRequestPage(value: number) {
    this.requestPage = value;
  }

  @actionBound
  openRequest({ iid, title }: GitLabMergeRequestDC) {
    const { project } = this.parentViewModel;
    const connectionId = this.globals.stores.settings.activeId;
    if (project && connectionId) {
      this.globals.navigation.mergeRequests.open(
        connectionId,
        project,
        iid,
        title,
      );
    }
  }
}
