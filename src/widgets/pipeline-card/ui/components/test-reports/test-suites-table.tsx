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

export function TestSuitesTable({
  suites,
  sort,
  onSelect,
  onSort,
}: TestSuitesTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="pipeline-test-report-table">
        <caption className="sr-only">{t('pipelines.testsSuites')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('pipelines.testsJob')}</th>
            {suiteMetrics.map(([key, label]) => (
              <th
                key={key}
                scope="col"
                className="whitespace-nowrap text-end"
                aria-sort={
                  sort?.key === key
                    ? sort.ascending
                      ? 'ascending'
                      : 'descending'
                    : undefined
                }
              >
                <button
                  type="button"
                  className="hover:underline"
                  onClick={() => onSort(key)}
                >
                  {t(label)}
                  {sort?.key === key && (
                    <span aria-hidden> {sort.ascending ? '↑' : '↓'}</span>
                  )}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {suites.map((suite) => (
            <tr key={suite.name}>
              <th scope="row">
                <button
                  type="button"
                  className="break-words text-left text-fg-link hover:underline"
                  onClick={() => onSelect(suite.name)}
                >
                  {suite.name}
                </button>
                {suite.suite_error && (
                  <p className="text-[var(--color-danger-fg)] text-xs">
                    {suite.suite_error}
                  </p>
                )}
              </th>
              {suiteMetrics.map(([key]) => (
                <td
                  key={key}
                  className="whitespace-nowrap text-end tabular-nums"
                >
                  {key === 'total_time'
                    ? formatTestDuration(suite[key])
                    : suite[key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
