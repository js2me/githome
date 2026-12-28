import { actionBound, computed, observable, observableRef } from '@xmob/core';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import type {
  GitLabMergeRequestDC,
  GitLabProjectDC,
} from '@/shared/api/gitlab/data-contracts';
import {
  type AnalyticsData,
  type AnalyticsScope,
  analyticsQueryKey,
  createAnalyticsQuery,
} from '@/shared/api/gitlab/queries/analytics';
import { t } from '@/shared/lib/i18n';
import { accountQuery } from '@/shared/lib/navigation/account-location';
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
import { formatNumber } from './format';

export const REQUEST_PAGE_SIZE = 10;

export class AnalyticsDashboardVM extends WorkspaceVM<{
  scope: AnalyticsScope | null;
  project?: GitLabProjectDC | null;
}> {
  @observable accessor period: Period = 90;
  @observable accessor author = '';
  @observable accessor branch = '';
  @observable accessor jira: JiraFilter = 'all';
  @observable accessor search = '';
  @observable accessor grouping: Grouping | null = null;
  @observable accessor sort: RequestSort = 'recent';
  @observable accessor authorMetric: 'count' | 'files' = 'count';
  @observable accessor requestPage = 0;
  @observableRef accessor analyticsProgress: AnalyticsData = {
    commits: [],
    mergedMergeRequests: [],
  };
  @observable accessor hasAnalyticsProgress = false;
  @observable accessor analyticsProgressKey: string | null = null;

  private analyticsRequestId = 0;

  readonly analyticsQuery = createAnalyticsQuery({
    globals: this.globals,
    abortSignal: this.unmountSignal,
    // Restarting an entire account scan would hide the partial results.
    queryOptions: this.isUserAnalytics ? { retry: false } : undefined,
    params: () => this.analyticsParams,
    onProgress: (key) => {
      const requestId = this.beginAnalyticsProgress(key);
      return (analytics) => this.updateAnalyticsProgress(requestId, analytics);
    },
  });

  @computed
  private get analyticsParams() {
    const { scope } = this.payload;
    return scope && { scope, since: this.range.since, until: this.range.until };
  }

  @computed
  get isUserAnalytics() {
    return this.payload.scope?.kind === 'user';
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
    const params = this.analyticsParams;
    return connection && params
      ? JSON.stringify(analyticsQueryKey({ connection, ...params }))
      : null;
  }

  @computed
  private get currentProgress() {
    return this.hasAnalyticsProgress &&
      this.analyticsProgressKey === this.currentAnalyticsKey
      ? this.analyticsProgress
      : undefined;
  }

  @computed
  get analytics(): AnalyticsData {
    return (
      this.analyticsQuery.data ??
      this.currentProgress ?? {
        commits: [],
        mergedMergeRequests: [],
      }
    );
  }

  @computed
  get hasAnalyticsData() {
    if (this.analyticsQuery.data !== undefined) return true;
    const progress = this.currentProgress;
    if (!progress) return false;
    return (
      !this.isUserAnalytics ||
      progress.commits.length > 0 ||
      progress.mergedMergeRequests.length > 0
    );
  }

  @computed
  get loadingMessage() {
    const progress = this.currentProgress;
    if (progress?.user) {
      const scan = progress.projectScan;
      if (!scan)
        return t('analytics.loadingUserProjects', {
          projects: formatNumber(
            Object.keys(progress.projectPaths ?? {}).length,
          ),
        });
      if (scan.checked < scan.total)
        return t('analytics.scanningUserProjects', {
          checked: formatNumber(scan.checked),
          total: formatNumber(scan.total),
        });
    }
    if (this.hasAnalyticsData)
      return t('analytics.loadingRemainingAnalyticsData');
    return t(
      this.isUserAnalytics
        ? 'analytics.loadingUserAnalytics'
        : 'analytics.loadingRepositoryAnalytics',
    );
  }

  @computed
  get rows() {
    const start = this.range.start.getTime();
    const end = Date.parse(this.range.until);
    return this.analytics.mergedMergeRequests
      .map((request) =>
        toRequestRow(
          request,
          request.project_id === undefined
            ? undefined
            : this.analytics.projectPaths?.[request.project_id],
        ),
      )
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
  private updateAnalyticsProgress(requestId: number, analytics: AnalyticsData) {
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
        ? t(
            this.isUserAnalytics
              ? 'analytics.couldNotLoadUserAnalytics'
              : 'analytics.couldNotLoadRepositoryAnalytics',
          )
        : null;
  }

  readonly retry = () => void this.analyticsQuery.refetch();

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

  requestHref(request: GitLabMergeRequestDC) {
    const connectionId = this.globals.stores.settings.activeId;
    if (!connectionId || !request.project_id) return;
    return this.globals.routes.mergeRequest.createUrl(
      {
        projectId: String(request.project_id),
        mergeRequestIid: String(request.iid),
      },
      accountQuery(connectionId),
      { mergeQuery: false },
    );
  }

  @actionBound
  openRequest({ iid, title }: GitLabMergeRequestDC) {
    const { project } = this.payload;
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
