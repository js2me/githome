import { withPropsViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { ChevronLeft } from '@/shared/lib/solid/icons';
import { formatTestDuration } from '../../../model/test-reports/report-view';
import { PipelineTestsVM } from '../../../model/test-reports/tests-view';
import { TestCasesTable } from './test-cases-table';
import { TestSuitesTable } from './test-suites-table';
import './test-reports.css';
export const PipelineTests = withPropsViewModel(
  PipelineTestsVM,
  ({ model }) => {
    const data = derived(() => model.payload.summary.data);
    const hasContent = derived(
      () =>
        data.value && (data.value.test_suites.length > 0 || model.showCases),
    );
    return (
      <div class="pipeline-test-report space-y-3">
        {model.failedQuery && (
          <div class="flex flex-wrap items-center gap-2">
            <p class="text-[var(--color-danger-fg)] text-sm" role="alert">
              {t('pipelines.testsCouldNotLoad')}
              {model.failedQuery.error &&
                ` — ${model.failedQuery.error.message}`}
            </p>
            <button
              type="button"
              class="glass-control rounded-md px-2 py-1 text-sm"
              disabled={model.failedQuery.isFetching}
              onClick={() => void model.failedQuery!.refetch()}
            >
              {t('common.retry')}
            </button>
          </div>
        )}
        {model.payload.summary.isLoading && (
          <p role="status" class="text-fg-muted text-sm">
            {t('common.loading')}
          </p>
        )}
        {data.value?.total.suite_error && (
          <p role="alert" class="text-[var(--color-danger-fg)] text-sm">
            {data.value.total.suite_error}
          </p>
        )}
        {data.value && !hasContent.value && (
          <p class="text-fg-muted text-sm">{t('pipelines.testsNoReport')}</p>
        )}
        {hasContent.value && (
          <>
            <div class="flex flex-wrap items-center gap-2">
              {model.suiteName !== null && (
                <button
                  type="button"
                  class="glass-control grid size-8 place-items-center rounded-md"
                  title={t('pipelines.testsSummary')}
                  aria-label={t('pipelines.testsSummary')}
                  onClick={() => model.selectSuite(null)}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </button>
              )}
              <h4 class="min-w-0 grow break-words font-semibold text-sm">
                {model.isSearching
                  ? t('pipelines.testsSearchResults', {
                      total: model.cases.length,
                    })
                  : (model.suiteName ?? t('pipelines.testsSummary'))}
              </h4>
              <input
                type="search"
                class="glass-input min-w-0 rounded-md px-2.5 py-1.5 text-sm"
                value={model.search}
                aria-label={t('pipelines.testsFilter')}
                placeholder={t('pipelines.testsFilter')}
                onInput={(event) => model.setSearch(event.target.value)}
              />
            </div>
            {model.isSearching && model.suiteName !== null && (
              <div class="flex flex-wrap items-center gap-2 text-fg-muted text-xs">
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
                    class="text-fg-link hover:underline"
                    onClick={model.searchAllSuites}
                  >
                    {t('pipelines.testsSearchAll')}
                  </button>
                )}
              </div>
            )}
            {!model.isSearching && model.metrics && (
              <dl class="pipeline-test-report-metrics rounded-lg border border-[var(--glass-border)] p-3 text-sm">
                <div>
                  <dt>{t('pipelines.testsTotal')}</dt>
                  <dd>{model.metrics.count}</dd>
                </div>
                <div>
                  <dt>{t('pipelines.passed')}</dt>
                  <dd>{model.metrics.success}</dd>
                </div>
                <div>
                  <dt>{t('pipelines.failed')}</dt>
                  <dd>{model.metrics.failed}</dd>
                </div>
                <div>
                  <dt>{t('pipelines.testsErrors')}</dt>
                  <dd>{model.metrics.error}</dd>
                </div>
                <div>
                  <dt>{t('pipelines.skipped')}</dt>
                  <dd>{model.metrics.skipped}</dd>
                </div>
                <div>
                  <dt>{t('pipelines.testsExecutionTime')}</dt>
                  <dd>{formatTestDuration(model.metrics.time)}</dd>
                </div>
                <div>
                  <dt>{t('pipelines.testsSuccessRate')}</dt>
                  <dd>{model.successRate}</dd>
                </div>
              </dl>
            )}
            {model.suiteError && (
              <p class="text-[var(--color-danger-fg)] text-sm" role="alert">
                {model.suiteError}
              </p>
            )}
            {model.showCases ? (
              model.report.isLoading ? (
                <p role="status" class="text-fg-muted text-sm">
                  {t('common.loading')}
                </p>
              ) : (
                model.report.data && (
                  <TestCasesTable
                    rows={model.visibleCases}
                    showJob={
                      model.isSearching &&
                      (model.suiteName === null || model.allSuites)
                    }
                    page={model.page}
                    pageCount={model.pageCount}
                    onPage={model.setPage}
                    emptyText={model.caseEmptyText}
                    pipelineWebUrl={model.payload.pipelineWebUrl}
                    sha={model.payload.sha}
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
