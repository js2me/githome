import { withViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import {
  ChevronLeft,
  ChevronRight,
  Folder,
  Magnifier,
} from '@/shared/lib/solid/icons';
import { Link } from '@/shared/ui/route-link/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { EnvironmentsPageVM } from '../../../model/list/environments-page';
import { OperationDialog } from './dialogs/operation-dialog';
import { EnvironmentRow } from './environment-row';
import { environmentButton, environmentInput, environmentLink } from './style';
import './styles.css';
export const EnvironmentsPage = withViewModel(
  EnvironmentsPageVM,
  ({ model }) => {
    const query = derived(() => model.list.data);
    return (
      <section
        class="environments-page w-full min-w-0"
        aria-label={t('environments.title')}
      >
        {model.folder && (
          <header class="mb-3 flex items-center gap-2">
            <Link
              className={environmentLink}
              href={model.listHref({
                folder: null,
              })}
            >
              {t('environments.title')}
            </Link>
            <ChevronRight className="size-4" aria-hidden="true" />
            <h2 class="font-semibold">{model.folder}</h2>
          </header>
        )}
        <div class="environments-toolbar">
          <nav
            class="flex flex-wrap gap-1"
            aria-label={t('environments.filterState')}
          >
            <Link
              className="environments-tab"
              aria-current={model.scope === 'active' ? 'page' : undefined}
              href={model.listHref({
                scope: null,
              })}
            >
              {t('environments.active')}
              {query.value && (
                <span class="environments-badge">{query.value.active}</span>
              )}
            </Link>
            <Link
              className="environments-tab"
              aria-current={model.scope === 'stopped' ? 'page' : undefined}
              href={model.listHref({
                scope: 'stopped',
              })}
            >
              {t('environments.stopped')}
              {query.value && (
                <span class="environments-badge">{query.value.stopped}</span>
              )}
            </Link>
          </nav>
          {!model.folder && (
            <div class="flex flex-wrap items-center gap-2 py-1">
              {(query.value?.canClean ?? model.canManage) && (
                <button
                  class={environmentButton}
                  type="button"
                  onClick={() =>
                    model.showOperation({
                      kind: 'cleanup',
                    })
                  }
                >
                  {t('environments.cleanup')}
                </button>
              )}
              {(query.value?.canEnableReview ?? model.canConfigure) && (
                <button
                  class={environmentButton}
                  type="button"
                  onClick={() =>
                    model.showOperation({
                      kind: 'review',
                    })
                  }
                >
                  {t('environments.reviewApps')}
                </button>
              )}
              {model.canManage && (
                <button
                  class="environments-primary min-h-8 rounded-lg px-3 py-1.5 font-semibold text-sm"
                  type="button"
                  onClick={() =>
                    model.showOperation({
                      kind: 'create',
                    })
                  }
                >
                  {t('environments.new')}
                </button>
              )}
            </div>
          )}
        </div>

        <label class="relative my-4 block">
          <Magnifier
            className="pointer-events-none absolute inset-s-3 top-1/2 size-4 -translate-y-1/2 text-fg-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            class={`${environmentInput} ps-9`}
            aria-label={t('environments.search')}
            placeholder={t('environments.search')}
            value={model.searchValue}
            onInput={(event) => model.setSearch(event.target.value)}
          />
        </label>

        {model.list.error && (
          <div class="flex flex-wrap items-center gap-3">
            <StatusMessage error>{t('environments.listError')}</StatusMessage>
            <button
              type="button"
              class={environmentButton}
              onClick={() => void model.list.refetch()}
            >
              {t('common.retry')}
            </button>
          </div>
        )}
        {!query.value && !model.list.error && (
          <StatusMessage error={Boolean(model.projectError)}>
            {model.projectError || t('common.loading')}
          </StatusMessage>
        )}
        {query.value && query.value.items.length === 0 && (
          <StatusMessage>
            {model.search.trim().length >= 3
              ? t('environments.noMatches')
              : t('environments.noEnvironments')}
          </StatusMessage>
        )}
        {query.value && query.value.items.length > 0 && (
          <table
            class="environments-table"
            aria-label={t('environments.title')}
          >
            <thead>
              <tr>
                <th scope="col">{t('environments.name')}</th>
                <th scope="col">{t('environments.deployments')}</th>
                <th scope="col">{t('environments.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {query.value.items.map((entry) =>
                entry.kind === 'folder' ? (
                  <tr>
                    <td colSpan={3}>
                      <Link
                        className={`inline-flex items-center gap-2 ${environmentLink}`}
                        href={model.listHref({
                          folder: entry.name,
                        })}
                      >
                        <Folder
                          className="size-4 text-fg-muted"
                          aria-hidden="true"
                        />
                        {entry.name}{' '}
                        <span class="environments-badge">{entry.size}</span>
                      </Link>
                    </td>
                  </tr>
                ) : (
                  <EnvironmentRow
                    item={entry.value}
                    model={model}
                    open={model.showOperation}
                  />
                ),
              )}
            </tbody>
          </table>
        )}
        {(model.page > 1 || query.value?.hasNextPage) && (
          <nav
            class="mt-4 flex items-center justify-center gap-3"
            aria-label={t('environments.pages')}
          >
            {model.page > 1 && (
              <Link
                className={environmentButton}
                href={model.listHref({
                  page: model.page > 2 ? String(model.page - 1) : null,
                })}
                aria-label={t('environments.previous')}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </Link>
            )}
            <span class="environments-badge">{model.page}</span>
            {query.value?.hasNextPage && (
              <Link
                className={environmentButton}
                href={model.listHref({
                  page: String(model.page + 1),
                })}
                aria-label={t('environments.next')}
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </Link>
            )}
          </nav>
        )}
        {model.operation && (
          <OperationDialog model={model} operation={model.operation} />
        )}
      </section>
    );
  },
);
