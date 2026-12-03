import type { ReactNode } from 'react';
import { t } from '@/shared/lib/i18n';
import {
  formatTestDuration,
  type TestCaseRow,
  testAttachmentUrl,
  testFileUrl,
  testStatusLabel,
} from '../../../model/test-reports/report-view';
import { PipelineCopyButton } from '../copy-button';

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

export function TestCasesTable({
  rows,
  showJob,
  emptyText,
  page,
  pageCount,
  onPage,
  pipelineWebUrl,
  sha,
  attachmentBase,
}: TestCasesTableProps) {
  if (!rows.length) return <p className="text-fg-muted text-sm">{emptyText}</p>;

  return (
    <>
      <div className="overflow-x-auto">
        <table className="pipeline-test-report-table">
          <caption className="sr-only">{t('pipelines.testsCases')}</caption>
          <thead>
            <tr>
              {showJob && <th scope="col">{t('pipelines.testsJob')}</th>}
              <th scope="col">{t('pipelines.testsSuite')}</th>
              <th scope="col">{t('pipelines.testsName')}</th>
              <th scope="col">{t('pipelines.testsFile')}</th>
              <th scope="col">{t('pipelines.status')}</th>
              <th scope="col" className="whitespace-nowrap text-end">
                {t('pipelines.testsExecutionTime')}
              </th>
              <th scope="col">{t('pipelines.testsDetails')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ suite, test, index }) => {
              const href = test.file
                ? testFileUrl(pipelineWebUrl, sha, test.file)
                : undefined;
              const attachment = testAttachmentUrl(
                attachmentBase,
                test.attachment_url,
              );
              const details =
                test.stack_trace || test.system_output || attachment;
              const displayName = test.name || t('pipelines.testsUnnamed');
              return (
                <tr
                  key={JSON.stringify([
                    suite,
                    test.classname,
                    test.name,
                    index,
                  ])}
                >
                  {showJob && <td>{suite}</td>}
                  <td>{test.classname || '—'}</td>
                  <th scope="row">{displayName}</th>
                  <td>
                    {test.file ? (
                      <div className="flex items-start gap-1">
                        {href ? (
                          <a
                            href={href}
                            target="_blank"
                            rel="noreferrer"
                            className="text-fg-link hover:underline"
                          >
                            {test.file}
                          </a>
                        ) : (
                          <span>{test.file}</span>
                        )}
                        <PipelineCopyButton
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
                      className="pipeline-test-report-status whitespace-nowrap"
                      data-status={test.status}
                    >
                      {testStatusLabel(test.status)}
                    </span>
                  </td>
                  <td className="whitespace-nowrap text-end tabular-nums">
                    {formatTestDuration(test.execution_time)}
                  </td>
                  <td>
                    {details ? (
                      <details>
                        <summary className="cursor-pointer whitespace-nowrap text-fg-link hover:underline">
                          {t('pipelines.testsViewDetails')}
                        </summary>
                        <dl className="mt-2 space-y-2">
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
                                <a
                                  className="text-fg-link hover:underline"
                                  href={attachment}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  {t('common.openInGitLab')}
                                </a>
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
      {pageCount > 1 && (
        <nav
          className="flex flex-wrap items-center justify-center gap-2 text-sm"
          aria-label={t('pipelines.testsCases')}
        >
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
            className="glass-control rounded-md px-2 py-1 disabled:opacity-50"
          >
            {t('issues.previous')}
          </button>
          <span role="status" className="text-fg-muted text-xs">
            {t('pipelines.testsPage', { current: page, total: pageCount })}
          </span>
          <button
            type="button"
            disabled={page >= pageCount}
            onClick={() => onPage(page + 1)}
            className="glass-control rounded-md px-2 py-1 disabled:opacity-50"
          >
            {t('issues.next')}
          </button>
        </nav>
      )}
    </>
  );
}

function output(label: string, value: string | null | undefined): ReactNode {
  return (
    value && (
      <div>
        <dt>{label}</dt>
        <dd>
          <pre className="pipeline-test-report-output text-fg-muted text-xs">
            {value}
          </pre>
        </dd>
      </div>
    )
  );
}
