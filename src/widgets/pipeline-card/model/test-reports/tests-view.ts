import { actionBound, computed, observable } from '@xmob/core';
import type { ViewModelParams } from 'mobx-view-model';
import {
  createPipelineTestReportQuery,
  type createPipelineTestReportSummaryQuery,
} from '@/shared/api/gitlab/queries/pipeline-test-reports';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { getLocale, t } from '@/shared/lib/i18n';
import { VM } from '@/shared/lib/view-models/vm';
import type { Globals } from '@/shared/model/globals';
import {
  filterTestCases,
  type SuiteMetric,
  type SuiteSort,
  testsPerPage,
} from './report-view';

interface PipelineTestsProps {
  projectId: number;
  pipelineId: number;
  summary: ReturnType<typeof createPipelineTestReportSummaryQuery>;
  pipelineWebUrl?: string;
  sha?: string;
}

export class PipelineTestsVM extends VM<PipelineTestsProps> {
  readonly report;
  @observable accessor suiteName: string | null = null;
  @observable accessor search = '';
  @observable accessor allSuites = false;
  @observable accessor requestedPage = 1;
  @observable accessor sort: SuiteSort | undefined;

  constructor(globals: Globals, params: ViewModelParams<PipelineTestsProps>) {
    super(globals, params);
    this.report = createPipelineTestReportQuery({
      globals,
      abortSignal: this.unmountSignal,
      params: () => {
        const { projectId, pipelineId } = this.payload;
        return this.showCases ? { projectId, pipelineId } : false;
      },
    });
  }

  @computed get attachmentBase() {
    const url = this.globals.stores.settings.activeConnection?.gitlabUrl;
    return url ? normalizeGitlabBaseUrl(url) : undefined;
  }

  @computed get isSearching() {
    return Boolean(this.search.trim());
  }

  @computed get showCases() {
    return this.suiteName !== null || this.isSearching;
  }

  @computed get selectedSuite() {
    return this.payload.summary.data?.test_suites.find(
      ({ name }) => name === this.suiteName,
    );
  }

  @computed get sortedSuites() {
    const suites = this.payload.summary.data?.test_suites ?? [];
    const { sort } = this;
    return sort
      ? suites.toSorted(
          (a, b) => (a[sort.key] - b[sort.key]) * (sort.ascending ? 1 : -1),
        )
      : suites;
  }

  @computed get metrics() {
    const suite = this.selectedSuite;
    if (suite && !this.allSuites)
      return {
        count: suite.total_count,
        time: suite.total_time,
        success: suite.success_count,
        failed: suite.failed_count,
        skipped: suite.skipped_count,
        error: suite.error_count,
      };
    return this.payload.summary.data?.total;
  }

  @computed get failedQuery() {
    const { summary } = this.payload;
    if (summary.error) return summary;
    if (this.showCases && this.report.error) return this.report;
    return undefined;
  }

  @computed get successRate() {
    const metrics = this.metrics;
    if (!metrics?.count || !Number.isFinite(metrics.success)) return '—';
    return new Intl.NumberFormat(getLocale(), {
      style: 'percent',
      maximumFractionDigits: 2,
    }).format(metrics.success / metrics.count);
  }

  @computed get suites() {
    return this.report.data?.test_suites ?? [];
  }

  @computed get suiteError() {
    if (!this.showCases || this.allSuites) return null;
    return (
      this.suites.find(({ name }) => name === this.suiteName)?.suite_error ??
      this.selectedSuite?.suite_error
    );
  }

  @computed get cases() {
    return filterTestCases(
      this.suites,
      this.allSuites ? null : this.suiteName,
      this.search,
    );
  }

  @computed get pageCount() {
    return Math.max(1, Math.ceil(this.cases.length / testsPerPage));
  }

  @computed get page() {
    return Math.min(this.requestedPage, this.pageCount);
  }

  @computed get visibleCases() {
    const offset = (this.page - 1) * testsPerPage;
    return this.cases.slice(offset, offset + testsPerPage);
  }

  @computed get caseEmptyText() {
    if (this.isSearching) return t('pipelines.testsNoMatches');
    if (this.selectedSuite?.total_count && !this.suiteError)
      return t('pipelines.testsArtifactsUnavailable');
    return t('pipelines.testsNoCases');
  }

  @actionBound selectSuite(name: string | null) {
    this.suiteName = name;
    this.search = '';
    this.allSuites = false;
    this.requestedPage = 1;
  }

  @actionBound setSearch(value: string) {
    this.search = value;
    this.requestedPage = 1;
    if (!value.trim()) this.allSuites = false;
  }

  @actionBound searchAllSuites() {
    this.allSuites = true;
    this.requestedPage = 1;
  }

  @actionBound setPage(page: number) {
    this.requestedPage = Math.max(1, Math.min(page, this.pageCount));
  }

  @actionBound sortBy(key: SuiteMetric) {
    this.sort = {
      key,
      ascending: this.sort?.key === key && !this.sort.ascending,
    };
  }
}
