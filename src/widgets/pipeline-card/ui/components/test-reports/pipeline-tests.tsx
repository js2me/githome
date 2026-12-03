import { ChevronLeft } from '@gravity-ui/icons';
import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { formatTestDuration } from '../../../model/test-reports/report-view';
import { PipelineTestsVM } from '../../../model/test-reports/tests-view';
import { TestCasesTable } from './test-cases-table';
import { TestSuitesTable } from './test-suites-table';
import './test-reports.css';

export const PipelineTests = withPropsViewModel(
  PipelineTestsVM,
  ({ model }) => {
    const { summary, pipelineWebUrl, sha } = model.payload;
    const { report, isSearching, showCases, suiteError, metrics, failedQuery } =
      model;
    const data = summary.data;
    const hasContent = data && (data.test_suites.length > 0 || showCases);

    return (
      <div className="pipeline-test-report space-y-3">
        {failedQuery && (
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[var(--color-danger-fg)] text-sm" role="alert">
              {t('pipelines.testsCouldNotLoad')}
              {failedQuery.error && ` — ${failedQuery.error.message}`}
            </p>
            <button
              type="button"
              className="glass-control rounded-md px-2 py-1 text-sm"
              disabled={failedQuery.isFetching}
              onClick={() => void failedQuery.refetch()}
            >
              {t('common.retry')}
            </button>
          </div>
        )}
        {summary.isLoading && (
          <p role="status" className="text-fg-muted text-sm">
            {t('common.loading')}
          </p>
        )}
        {data?.total.suite_error && (
          <p role="alert" className="text-[var(--color-danger-fg)] text-sm">
            {data.total.suite_error}
          </p>
        )}
        {data && !hasContent && (
          <p className="text-fg-muted text-sm">
            {t('pipelines.testsNoReport')}
          </p>
        )}
        {hasContent && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {model.suiteName !== null && (
                <button
                  type="button"
                  className="glass-control grid size-8 place-items-center rounded-md"
                  title={t('pipelines.testsSummary')}
                  aria-label={t('pipelines.testsSummary')}
                  onClick={() => model.selectSuite(null)}
                >
                  <ChevronLeft className="size-4" aria-hidden />
                </button>
              )}
              <h4 className="min-w-0 grow break-words font-semibold text-sm">
                {isSearching
                  ? t('pipelines.testsSearchResults', {
                      total: model.cases.length,
                    })
                  : (model.suiteName ?? t('pipelines.testsSummary'))}
              </h4>
              <input
                type="search"
                className="glass-input min-w-0 rounded-md px-2.5 py-1.5 text-sm"
                value={model.search}
                aria-label={t('pipelines.testsFilter')}
                placeholder={t('pipelines.testsFilter')}
                onChange={(event) => model.setSearch(event.target.value)}
              />
            </div>
            {isSearching && model.suiteName !== null && (
              <div className="flex flex-wrap items-center gap-2 text-fg-muted text-xs">
                <span>
                  {model.allSuites
                    ? t('pipelines.testsAllSuites')
                    : t('pipelines.testsInSuite', {
                        name: model.suiteName,
                      })}
                </span>
                {!model.allSuites && (
                  <button
                    type="button"
                    className="text-fg-link hover:underline"
                    onClick={model.searchAllSuites}
                  >
                    {t('pipelines.testsSearchAll')}
                  </button>
                )}
              </div>
            )}
            {!isSearching && metrics && (
              <dl className="pipeline-test-report-metrics rounded-lg border border-[var(--glass-border)] p-3 text-sm">
                <div>
                  <dt>{t('pipelines.testsTotal')}</dt>
                  <dd>{metrics.count}</dd>
                </div>
                <div>
                  <dt>{t('pipelines.passed')}</dt>
                  <dd>{metrics.success}</dd>
                </div>
                <div>
                  <dt>{t('pipelines.failed')}</dt>
                  <dd>{metrics.failed}</dd>
                </div>
                <div>
                  <dt>{t('pipelines.testsErrors')}</dt>
                  <dd>{metrics.error}</dd>
                </div>
                <div>
                  <dt>{t('pipelines.skipped')}</dt>
                  <dd>{metrics.skipped}</dd>
                </div>
                <div>
                  <dt>{t('pipelines.testsExecutionTime')}</dt>
                  <dd>{formatTestDuration(metrics.time)}</dd>
                </div>
                <div>
                  <dt>{t('pipelines.testsSuccessRate')}</dt>
                  <dd>{model.successRate}</dd>
                </div>
              </dl>
            )}
            {suiteError && (
              <p className="text-[var(--color-danger-fg)] text-sm" role="alert">
                {suiteError}
              </p>
            )}
            {showCases ? (
              report.isLoading ? (
                <p role="status" className="text-fg-muted text-sm">
                  {t('common.loading')}
                </p>
              ) : (
                report.data && (
                  <TestCasesTable
                    rows={model.visibleCases}
                    showJob={
                      isSearching &&
                      (model.suiteName === null || model.allSuites)
                    }
                    page={model.page}
                    pageCount={model.pageCount}
                    onPage={model.setPage}
                    emptyText={model.caseEmptyText}
                    pipelineWebUrl={pipelineWebUrl}
                    sha={sha}
                    attachmentBase={model.attachmentBase}
                  />
                )
              )
            ) : (
              <TestSuitesTable
                suites={model.sortedSuites}
                sort={model.sort}
                onSelect={model.selectSuite}
                onSort={model.sortBy}
              />
            )}
          </>
        )}
      </div>
    );
  },
);
