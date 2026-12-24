import type { JSX } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import {
  formatTestDuration,
  type TestCaseRow,
  testAttachmentUrl,
  testFileUrl,
  testStatusLabel,
} from '../../../model/test-reports/report-view';

interface TestCasesTableProps {
  rows: readonly TestCaseRow[];
  showJob: boolean;
  emptyText: string;
  page: number;
  pageCount: number;
  onPage: (page: number) => void;
  pipelineWebUrl?: string;
  sha?: string;
  attachmentBase?: string;
}
export function TestCasesTable(_props: TestCasesTableProps) {
  return (
    <>
      {(() => {
        if (!_props.rows.length)
          return <p class="text-fg-muted text-sm">{_props.emptyText}</p>;
        return (
          <>
            <div class="overflow-x-auto">
              <table class="pipeline-test-report-table">
                <caption class="sr-only">{t('pipelines.testsCases')}</caption>
                <thead>
                  <tr>
                    {_props.showJob && (
                      <th scope="col">{t('pipelines.testsJob')}</th>
                    )}
                    <th scope="col">{t('pipelines.testsSuite')}</th>
                    <th scope="col">{t('pipelines.testsName')}</th>
                    <th scope="col">{t('pipelines.testsFile')}</th>
                    <th scope="col">{t('pipelines.status')}</th>
                    <th scope="col" class="whitespace-nowrap text-end">
                      {t('pipelines.testsExecutionTime')}
                    </th>
                    <th scope="col">{t('pipelines.testsDetails')}</th>
                  </tr>
                </thead>
                <tbody>
                  {_props.rows.map(({ suite, test }) => {
                    const href = test.file
                      ? testFileUrl(
                          _props.pipelineWebUrl,
                          _props.sha,
                          test.file,
                        )
                      : undefined;
                    const attachment = testAttachmentUrl(
                      _props.attachmentBase,
                      test.attachment_url,
                    );
                    const details =
                      test.stack_trace || test.system_output || attachment;
                    const displayName =
                      test.name || t('pipelines.testsUnnamed');
                    return (
                      <tr>
                        {_props.showJob && <td>{suite}</td>}
                        <td>{test.classname || '—'}</td>
                        <th scope="row">{displayName}</th>
                        <td>
                          {test.file ? (
                            <div class="flex items-start gap-1">
                              {href ? (
                                <a
                                  href={href}
                                  target="_blank"
                                  rel="noreferrer"
                                  class="text-fg-link hover:underline"
                                >
                                  {test.file}
                                </a>
                              ) : (
                                <span>{test.file}</span>
                              )}
                              <CopyButton
                                value={test.file}
                                label={t('diff.copyPath')}
                                className="glass-control pipeline-test-report-copy grid size-6 shrink-0 place-items-center rounded-sm"
                              />
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td>
                          <span
                            class="pipeline-test-report-status whitespace-nowrap"
                            data-status={test.status}
                          >
                            {testStatusLabel(test.status)}
                          </span>
                        </td>
                        <td class="whitespace-nowrap text-end tabular-nums">
                          {formatTestDuration(test.execution_time)}
                        </td>
                        <td>
                          {details ? (
                            <details>
                              <summary class="cursor-pointer whitespace-nowrap text-fg-link hover:underline">
                                {t('pipelines.testsViewDetails')}
                              </summary>
                              <dl class="mt-2 space-y-2">
                                {output(
                                  t('pipelines.testsStackTrace'),
                                  test.stack_trace,
                                )}
                                {test.system_output !== test.stack_trace &&
                                  output(
                                    t('pipelines.testsOutput'),
                                    test.system_output,
                                  )}
                                {attachment && (
                                  <div>
                                    <dt>{t('pipelines.testsAttachment')}</dt>
                                    <dd>
                                      <CopyButton
                                        className="glass-control inline-flex min-h-8 items-center gap-1.5 rounded-md px-2"
                                        value={attachment}
                                      />
                                    </dd>
                                  </div>
                                )}
                              </dl>
                            </details>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {_props.pageCount > 1 && (
              <nav
                class="flex flex-wrap items-center justify-center gap-2 text-sm"
                aria-label={t('pipelines.testsCases')}
              >
                <button
                  type="button"
                  disabled={_props.page <= 1}
                  onClick={() => _props.onPage(_props.page - 1)}
                  class="glass-control rounded-md px-2 py-1 disabled:opacity-50"
                >
                  {t('issues.previous')}
                </button>
                <span role="status" class="text-fg-muted text-xs">
                  {t('pipelines.testsPage', {
                    current: _props.page,
                    total: _props.pageCount,
                  })}
                </span>
                <button
                  type="button"
                  disabled={_props.page >= _props.pageCount}
                  onClick={() => _props.onPage(_props.page + 1)}
                  class="glass-control rounded-md px-2 py-1 disabled:opacity-50"
                >
                  {t('issues.next')}
                </button>
              </nav>
            )}
          </>
        );
      })()}
    </>
  );
}
function output(label: string, value: string | null | undefined): JSX.Element {
  return (
    value && (
      <div>
        <dt>{label}</dt>
        <dd>
          <pre class="pipeline-test-report-output text-fg-muted text-xs">
            {value}
          </pre>
        </dd>
      </div>
    )
  );
}
