import { withPropsViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { t } from '@/shared/lib/i18n';
import {
  BarsAscendingAlignLeftArrowUp,
  BarsDescendingAlignLeftArrowDown,
  ChevronLeft,
  ChevronRight,
} from '@/shared/lib/solid/icons';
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
    const ascending = () => model.direction === 'asc';
    const Direction = ascending()
      ? BarsAscendingAlignLeftArrowUp
      : BarsDescendingAlignLeftArrowDown;
    return (
      <section
        class="deployment-history min-w-0"
        aria-label={t('environments.history')}
        aria-busy={model.history.isFetching || undefined}
      >
        <div class="mb-2 flex justify-end">
          <div class="deployment-sort">
            <select
              aria-label={t('environments.sortBy')}
              value={model.orderBy}
              disabled={model.pending}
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
              class="deployment-button"
              type="button"
              disabled={model.pending}
              aria-label={t(
                ascending()
                  ? 'environments.sortAscending'
                  : 'environments.sortDescending',
              )}
              onClick={model.reverse}
            >
              <Direction className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
        {model.action && (
          <div
            class="glass-panel my-2 flex flex-wrap items-center gap-2 rounded-lg p-3"
            role="group"
            aria-label={t('environments.confirmAction')}
          >
            <p class="me-auto">
              {t(
                model.action.kind === 'play'
                  ? 'environments.confirmDeploy'
                  : model.action.deployment.is_last
                    ? 'environments.confirmRetry'
                    : 'environments.confirmRollback',
                {
                  name: model.target.environmentName,
                  job: model.action.name,
                  id: model.action.deployment.iid ?? model.action.deployment.id,
                },
              )}
            </p>
            <button
              class="deployment-button"
              type="button"
              disabled={model.pending}
              onClick={() => model.select(null)}
            >
              {t('common.cancel')}
            </button>
            <button
              class="glass-primary rounded-lg px-3 py-1.5"
              type="button"
              disabled={model.pending}
              onClick={() => void model.run()}
            >
              {t(
                model.pending ? 'common.loading' : 'environments.confirmAction',
              )}
            </button>
            {model.error && (
              <StatusMessage className="basis-full" error>
                {model.error}
              </StatusMessage>
            )}
          </div>
        )}
        {model.history.isLoading && (
          <StatusMessage>{t('common.loading')}</StatusMessage>
        )}
        {model.history.error && (
          <div class="flex flex-wrap items-center gap-2">
            <StatusMessage error>
              {t('environments.historyError')}
            </StatusMessage>
            <button
              class="deployment-button"
              type="button"
              onClick={() => void model.history.refetch()}
            >
              {t('common.retry')}
            </button>
          </div>
        )}
        {model.history.data?.items?.length ? (
          <div
            class="deployment-table-scroll"
            tabIndex={0}
            role="region"
            aria-label={t('environments.history')}
          >
            <table
              class="deployment-table"
              aria-label={t('environments.history')}
            >
              <thead>
                <tr>
                  <For each={columns}>
                    {(label) => <th scope="col">{t(label)}</th>}
                  </For>
                </tr>
              </thead>
              <tbody>
                {model.history.data?.items.map((item) => (
                  <HistoryRow
                    item={item}
                    base={normalizeGitlabBaseUrl(
                      model.target.connection.gitlabUrl,
                    )}
                    model={model}
                  />
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          model.history.data?.items &&
          !model.history.error && (
            <StatusMessage>{t('environments.empty')}</StatusMessage>
          )
        )}
        {(model.page > 1 || model.history.data?.hasNextPage) && (
          <nav
            class="mt-3 flex items-center justify-center gap-2"
            aria-label={t('environments.pages')}
          >
            <button
              type="button"
              class="deployment-button"
              aria-label={t('environments.previous')}
              disabled={
                model.page <= 1 || model.history.isFetching || model.pending
              }
              onClick={model.previous}
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>
            <span>{model.page}</span>
            <button
              type="button"
              class="deployment-button"
              aria-label={t('environments.next')}
              disabled={
                !model.history.data?.hasNextPage ||
                model.history.isFetching ||
                model.pending
              }
              onClick={model.next}
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          </nav>
        )}
      </section>
    );
  },
);
