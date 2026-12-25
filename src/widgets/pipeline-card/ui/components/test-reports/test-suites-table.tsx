import { For } from 'solid-js';
import type { GitLabTestSuiteSummary } from '@/shared/api/gitlab/endpoints/pipelines/tests/types';
import { t } from '@/shared/lib/i18n';
import {
  formatTestDuration,
  type SuiteMetric,
  type SuiteSort,
  suiteMetrics,
} from '../../../model/test-reports/report-view';

interface TestSuitesTableProps {
  suites: readonly GitLabTestSuiteSummary[];
  sort?: SuiteSort;
  onSelect: (suite: string) => void;
  onSort: (key: SuiteMetric) => void;
}
export function TestSuitesTable(props: TestSuitesTableProps) {
  return (
    <div class="overflow-x-auto">
      <table class="pipeline-test-report-table">
        <caption class="sr-only">{t('pipelines.testsSuites')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('pipelines.testsJob')}</th>
            <For each={suiteMetrics}>
              {([key, label]) => (
                <th
                  scope="col"
                  class="whitespace-nowrap text-end"
                  aria-sort={
                    props.sort?.key === key
                      ? props.sort.ascending
                        ? 'ascending'
                        : 'descending'
                      : undefined
                  }
                >
                  <button
                    type="button"
                    class="hover:underline"
                    onClick={() => props.onSort(key)}
                  >
                    {t(label)}
                    {props.sort?.key === key && (
                      <span aria-hidden="true">
                        {' '}
                        {props.sort.ascending ? '↑' : '↓'}
                      </span>
                    )}
                  </button>
                </th>
              )}
            </For>
          </tr>
        </thead>
        <tbody>
          {props.suites.map((suite) => (
            <tr>
              <th scope="row">
                <button
                  type="button"
                  class="break-words text-left text-fg-link hover:underline"
                  onClick={() => props.onSelect(suite.name)}
                >
                  {suite.name}
                </button>
                {suite.suite_error && (
                  <p class="text-[var(--color-danger-fg)] text-xs">
                    {suite.suite_error}
                  </p>
                )}
              </th>
              <For each={suiteMetrics}>
                {([key]) => (
                  <td class="whitespace-nowrap text-end tabular-nums">
                    {key === 'total_time'
                      ? formatTestDuration(suite[key])
                      : suite[key]}
                  </td>
                )}
              </For>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
