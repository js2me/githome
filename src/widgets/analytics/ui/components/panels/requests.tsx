import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { ChevronLeft, ChevronRight } from '@/shared/lib/solid/icons';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
import { Link } from '@/shared/ui/route-link/ui';
import type { RequestSort } from '../../../model/dashboard';
import {
  formatDate,
  formatDuration,
  formatFiles,
  formatNumber,
} from '../../../model/format';
import {
  type AnalyticsDashboardVM,
  REQUEST_PAGE_SIZE,
} from '../../../model/vm';
export const AnalyticsRequests = ({
  model,
}: {
  model: AnalyticsDashboardVM;
}) => {
  const total = derived(() => model.filteredRows.length);
  return (
    <section class="analytics-panel analytics-requests">
      <div class="analytics-panel-head">
        <div>
          <h3>
            {t('analytics.mergedRequests')}{' '}
            <span class="analytics-badge">{formatNumber(total.value)}</span>
          </h3>
          <p>{t('analytics.requestsHint')}</p>
        </div>
        <label class="analytics-field">
          {t('analytics.sortBy')}
          <select
            class="glass-input"
            value={model.sort}
            onChange={(event) =>
              model.setSort(event.currentTarget.value as RequestSort)
            }
          >
            <option value="recent">{t('analytics.newestFirst')}</option>
            <option value="files">{t('analytics.mostFiles')}</option>
            <option value="slowest">{t('analytics.slowestFirst')}</option>
          </select>
        </label>
      </div>
      {model.visibleRows.length ? (
        <>
          <div class="analytics-table-scroll">
            <table aria-label={t('analytics.mergedRequests')}>
              <thead>
                <tr>
                  <th scope="col">MR</th>
                  <th scope="col">
                    {t(
                      model.isUserAnalytics
                        ? 'analytics.project'
                        : 'analytics.author',
                    )}
                  </th>
                  <th scope="col">{t('analytics.targetBranch')}</th>
                  <th scope="col">{t('analytics.mergedAt')}</th>
                  <th scope="col">{t('analytics.mergeTime')}</th>
                  <th scope="col">{t('analytics.files')}</th>
                  <th scope="col">{t('analytics.jira')}</th>
                </tr>
              </thead>
              <tbody>
                {model.visibleRows.map((row) => {
                  const href = model.isUserAnalytics
                    ? model.requestHref(row.request)
                    : undefined;
                  const requestTitle = (
                    <>
                      <span>!{row.request.iid}</span>
                      <strong>{row.request.title}</strong>
                    </>
                  );
                  return (
                    <tr>
                      <td>
                        {model.isUserAnalytics ? (
                          href ? (
                            <Link
                              href={href}
                              className="analytics-request-link"
                            >
                              {requestTitle}
                            </Link>
                          ) : (
                            requestTitle
                          )
                        ) : (
                          <button
                            type="button"
                            class="analytics-request-link"
                            onClick={() => model.openRequest(row.request)}
                          >
                            {requestTitle}
                          </button>
                        )}
                      </td>
                      <td>
                        {model.isUserAnalytics ? (
                          row.projectPath ||
                          (row.request.project_id
                            ? t('home.activityProject', {
                                id: row.request.project_id,
                              })
                            : '—')
                        ) : (
                          <GitlabUserPopover
                            className="[&:is(button)]:text-fg-link"
                            user={row.request.author}
                          >
                            {row.name || t('analytics.unnamed')}
                          </GitlabUserPopover>
                        )}
                      </td>
                      <td>
                        <code>{row.branch || '—'}</code>
                      </td>
                      <td>
                        <time dateTime={row.request.merged_at ?? undefined}>
                          {formatDate(row.mergedAt, true)}
                        </time>
                      </td>
                      <td>{formatDuration(row.duration)}</td>
                      <td>{formatFiles(row.files, row.filesCapped)}</td>
                      <td>
                        <div class="analytics-issue-keys">
                          {row.jira.length
                            ? row.jira.map((key) => (
                                <button
                                  class="analytics-badge"
                                  type="button"
                                  onClick={() => model.setSearch(key)}
                                >
                                  {key}
                                </button>
                              ))
                            : '—'}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {model.requestPageCount > 1 && (
            <div class="analytics-pagination">
              <span aria-live="polite">
                {t('analytics.requestPageRange', {
                  start: formatNumber(
                    model.currentPage * REQUEST_PAGE_SIZE + 1,
                  ),
                  end: formatNumber(
                    model.currentPage * REQUEST_PAGE_SIZE +
                      model.visibleRows.length,
                  ),
                  total: formatNumber(total.value),
                })}
              </span>
              <div class="analytics-segment">
                <button
                  type="button"
                  disabled={model.currentPage === 0}
                  aria-label={t('analytics.previousPage')}
                  onClick={() => model.setRequestPage(model.currentPage - 1)}
                >
                  <ChevronLeft aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={model.currentPage >= model.requestPageCount - 1}
                  aria-label={t('analytics.nextPage')}
                  onClick={() => model.setRequestPage(model.currentPage + 1)}
                >
                  <ChevronRight aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        <p class="analytics-empty">
          {t(
            model.hasFilters
              ? 'analytics.noMatchedRequests'
              : 'analytics.noMergedRequestsInThisPeriod',
          )}
        </p>
      )}
    </section>
  );
};
