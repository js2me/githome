import { ChevronLeft, ChevronRight } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { Link } from 'mobx-route/react';
import { t } from '@/shared/lib/i18n';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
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

export const AnalyticsRequests = observer(
  ({ model }: { model: AnalyticsDashboardVM }) => {
    const {
      visibleRows: rows,
      currentPage: page,
      requestPageCount: pageCount,
    } = model;
    const total = model.filteredRows.length;
    return (
      <section className="analytics-panel analytics-requests">
        <div className="analytics-panel-head">
          <div>
            <h3>
              {t('analytics.mergedRequests')}{' '}
              <span className="analytics-badge">{formatNumber(total)}</span>
            </h3>
            <p>{t('analytics.requestsHint')}</p>
          </div>
          <label className="analytics-field">
            {t('analytics.sortBy')}
            <select
              className="glass-input"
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
        {rows.length ? (
          <>
            <div className="analytics-table-scroll">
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
                  {rows.map((row) => {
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
                      <tr key={row.request.id}>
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
                              className="analytics-request-link"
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
                          <div className="analytics-issue-keys">
                            {row.jira.length
                              ? row.jira.map((key) => (
                                  <button
                                    className="analytics-badge"
                                    key={key}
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
            {pageCount > 1 && (
              <div className="analytics-pagination">
                <span aria-live="polite">
                  {t('analytics.requestPageRange', {
                    start: formatNumber(page * REQUEST_PAGE_SIZE + 1),
                    end: formatNumber(page * REQUEST_PAGE_SIZE + rows.length),
                    total: formatNumber(total),
                  })}
                </span>
                <div className="analytics-segment">
                  <button
                    type="button"
                    disabled={page === 0}
                    aria-label={t('analytics.previousPage')}
                    onClick={() => model.setRequestPage(page - 1)}
                  >
                    <ChevronLeft aria-hidden />
                  </button>
                  <button
                    type="button"
                    disabled={page >= pageCount - 1}
                    aria-label={t('analytics.nextPage')}
                    onClick={() => model.setRequestPage(page + 1)}
                  >
                    <ChevronRight aria-hidden />
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <p className="analytics-empty">
            {t(
              model.hasFilters
                ? 'analytics.noMatchedRequests'
                : 'analytics.noMergedRequestsInThisPeriod',
            )}
          </p>
        )}
      </section>
    );
  },
);
