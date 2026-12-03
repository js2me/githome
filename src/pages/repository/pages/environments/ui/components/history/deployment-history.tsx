import {
  BarsAscendingAlignLeftArrowUp,
  BarsDescendingAlignLeftArrowDown,
  ChevronLeft,
  ChevronRight,
} from '@gravity-ui/icons';
import { withPropsViewModel } from 'mobx-view-model-react';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { DeploymentHistoryVM } from '../../../model/history/deployment-history';
import { HistoryRow } from './history-row';
import './styles.css';

const columns = [
  'environments.status',
  'environments.id',
  'environments.triggerer',
  'environments.commit',
  'environments.job',
  'environments.created',
  'environments.finished',
  'environments.actions',
] as const;

export const DeploymentHistory = withPropsViewModel(
  DeploymentHistoryVM,
  ({ model }) => {
    const { history, action, pending, target } = model;
    const rows = history.data?.items;
    const base = normalizeGitlabBaseUrl(target.connection.gitlabUrl);
    const ascending = model.direction === 'asc';
    const Direction = ascending
      ? BarsAscendingAlignLeftArrowUp
      : BarsDescendingAlignLeftArrowDown;

    return (
      <section
        className="deployment-history min-w-0"
        aria-label={t('environments.history')}
        aria-busy={history.isFetching || undefined}
      >
        <div className="mb-2 flex justify-end">
          <div className="deployment-sort">
            <select
              aria-label={t('environments.sortBy')}
              value={model.orderBy}
              disabled={pending}
              onChange={(event) =>
                model.sort(
                  event.target.value === 'finished' ? 'finished' : 'created',
                )
              }
            >
              <option value="created">{t('environments.createdOn')}</option>
              <option value="finished">{t('environments.finishedOn')}</option>
            </select>
            <button
              className="deployment-button"
              type="button"
              disabled={pending}
              aria-label={t(
                ascending
                  ? 'environments.sortAscending'
                  : 'environments.sortDescending',
              )}
              onClick={model.reverse}
            >
              <Direction className="size-4" aria-hidden />
            </button>
          </div>
        </div>
        {action && (
          <div
            className="glass-panel my-2 flex flex-wrap items-center gap-2 rounded-lg p-3"
            role="group"
            aria-label={t('environments.confirmAction')}
          >
            <p className="me-auto">
              {t(
                action.kind === 'play'
                  ? 'environments.confirmDeploy'
                  : action.deployment.is_last
                    ? 'environments.confirmRetry'
                    : 'environments.confirmRollback',
                {
                  name: target.environmentName,
                  job: action.name,
                  id: action.deployment.iid ?? action.deployment.id,
                },
              )}
            </p>
            <button
              className="deployment-button"
              type="button"
              disabled={pending}
              onClick={() => model.select(null)}
            >
              {t('common.cancel')}
            </button>
            <button
              className="glass-primary rounded-lg px-3 py-1.5"
              type="button"
              disabled={pending}
              onClick={() => void model.run()}
            >
              {t(pending ? 'common.loading' : 'environments.confirmAction')}
            </button>
            {model.error && (
              <StatusMessage className="basis-full" error>
                {model.error}
              </StatusMessage>
            )}
          </div>
        )}
        {history.isLoading && (
          <StatusMessage>{t('common.loading')}</StatusMessage>
        )}
        {history.error && (
          <div className="flex flex-wrap items-center gap-2">
            <StatusMessage error>
              {t('environments.historyError')}
            </StatusMessage>
            <button
              className="deployment-button"
              type="button"
              onClick={() => void history.refetch()}
            >
              {t('common.retry')}
            </button>
          </div>
        )}
        {rows?.length ? (
          <div
            className="deployment-table-scroll"
            tabIndex={0}
            role="region"
            aria-label={t('environments.history')}
          >
            <table
              className="deployment-table"
              aria-label={t('environments.history')}
            >
              <thead>
                <tr>
                  {columns.map((label) => (
                    <th key={label} scope="col">
                      {t(label)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((item) => (
                  <HistoryRow
                    key={item.id}
                    item={item}
                    base={base}
                    model={model}
                  />
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          rows &&
          !history.error && (
            <StatusMessage>{t('environments.empty')}</StatusMessage>
          )
        )}
        {(model.page > 1 || history.data?.hasNextPage) && (
          <nav
            className="mt-3 flex items-center justify-center gap-2"
            aria-label={t('environments.pages')}
          >
            <button
              type="button"
              className="deployment-button"
              aria-label={t('environments.previous')}
              disabled={model.page <= 1 || history.isFetching || pending}
              onClick={model.previous}
            >
              <ChevronLeft className="size-4" aria-hidden />
            </button>
            <span>{model.page}</span>
            <button
              type="button"
              className="deployment-button"
              aria-label={t('environments.next')}
              disabled={
                !history.data?.hasNextPage || history.isFetching || pending
              }
              onClick={model.next}
            >
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </nav>
        )}
      </section>
    );
  },
);
