import {
  ChevronLeft,
  ChevronRight,
  Folder,
  Magnifier,
} from '@gravity-ui/icons';
import { Link } from 'mobx-route/react';
import { withViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { EnvironmentsPageVM } from '../../../model/list/environments-page';
import { OperationDialog } from './dialogs/operation-dialog';
import { EnvironmentRow } from './environment-row';
import { environmentButton, environmentInput, environmentLink } from './style';
import './styles.css';

export const EnvironmentsPage = withViewModel(
  EnvironmentsPageVM,
  ({ model }) => {
    const { list, scope, folder, page, operation, showOperation } = model;
    const query = list.data;

    return (
      <section
        className="environments-page w-full min-w-0"
        aria-label={t('environments.title')}
      >
        {folder && (
          <header className="mb-3 flex items-center gap-2">
            <Link
              className={environmentLink}
              href={model.listHref({ folder: null })}
            >
              {t('environments.title')}
            </Link>
            <ChevronRight className="size-4" aria-hidden />
            <h2 className="font-semibold">{folder}</h2>
          </header>
        )}
        <div className="environments-toolbar">
          <nav
            className="flex flex-wrap gap-1"
            aria-label={t('environments.filterState')}
          >
            <Link
              className="environments-tab"
              aria-current={scope === 'active' ? 'page' : undefined}
              href={model.listHref({ scope: null })}
            >
              {t('environments.active')}
              {query && (
                <span className="environments-badge">{query.active}</span>
              )}
            </Link>
            <Link
              className="environments-tab"
              aria-current={scope === 'stopped' ? 'page' : undefined}
              href={model.listHref({ scope: 'stopped' })}
            >
              {t('environments.stopped')}
              {query && (
                <span className="environments-badge">{query.stopped}</span>
              )}
            </Link>
          </nav>
          {!folder && (
            <div className="flex flex-wrap items-center gap-2 py-1">
              {(query?.canClean ?? model.canManage) && (
                <button
                  className={environmentButton}
                  type="button"
                  onClick={() => showOperation({ kind: 'cleanup' })}
                >
                  {t('environments.cleanup')}
                </button>
              )}
              {(query?.canEnableReview ?? model.canConfigure) && (
                <button
                  className={environmentButton}
                  type="button"
                  onClick={() => showOperation({ kind: 'review' })}
                >
                  {t('environments.reviewApps')}
                </button>
              )}
              {model.canManage && (
                <button
                  className="environments-primary min-h-8 rounded-lg px-3 py-1.5 font-semibold text-sm"
                  type="button"
                  onClick={() => showOperation({ kind: 'create' })}
                >
                  {t('environments.new')}
                </button>
              )}
            </div>
          )}
        </div>

        <label className="relative my-4 block">
          <Magnifier
            className="pointer-events-none absolute inset-s-3 top-1/2 size-4 -translate-y-1/2 text-fg-muted"
            aria-hidden
          />
          <input
            type="search"
            className={`${environmentInput} ps-9`}
            aria-label={t('environments.search')}
            placeholder={t('environments.search')}
            value={model.searchValue}
            onChange={(event) => model.setSearch(event.target.value)}
          />
        </label>

        {list.error && (
          <div className="flex flex-wrap items-center gap-3">
            <StatusMessage error>{t('environments.listError')}</StatusMessage>
            <button
              type="button"
              className={environmentButton}
              onClick={() => void list.refetch()}
            >
              {t('common.retry')}
            </button>
          </div>
        )}
        {!query && !list.error && (
          <StatusMessage error={Boolean(model.projectError)}>
            {model.projectError || t('common.loading')}
          </StatusMessage>
        )}
        {query && query.items.length === 0 && (
          <StatusMessage>
            {model.search.trim().length >= 3
              ? t('environments.noMatches')
              : t('environments.noEnvironments')}
          </StatusMessage>
        )}
        {query && query.items.length > 0 && (
          <table
            className="environments-table"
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
              {query.items.map((entry) =>
                entry.kind === 'folder' ? (
                  <tr key={`folder:${entry.name}`}>
                    <td colSpan={3}>
                      <Link
                        className={`inline-flex items-center gap-2 ${environmentLink}`}
                        href={model.listHref({ folder: entry.name })}
                      >
                        <Folder className="size-4 text-fg-muted" aria-hidden />
                        {entry.name}{' '}
                        <span className="environments-badge">{entry.size}</span>
                      </Link>
                    </td>
                  </tr>
                ) : (
                  <EnvironmentRow
                    key={entry.value.id}
                    item={entry.value}
                    model={model}
                    open={showOperation}
                  />
                ),
              )}
            </tbody>
          </table>
        )}
        {(page > 1 || query?.hasNextPage) && (
          <nav
            className="mt-4 flex items-center justify-center gap-3"
            aria-label={t('environments.pages')}
          >
            {page > 1 && (
              <Link
                className={environmentButton}
                href={model.listHref({
                  page: page > 2 ? String(page - 1) : null,
                })}
                aria-label={t('environments.previous')}
              >
                <ChevronLeft className="size-4" aria-hidden />
              </Link>
            )}
            <span className="environments-badge">{page}</span>
            {query?.hasNextPage && (
              <Link
                className={environmentButton}
                href={model.listHref({ page: String(page + 1) })}
                aria-label={t('environments.next')}
              >
                <ChevronRight className="size-4" aria-hidden />
              </Link>
            )}
          </nav>
        )}
        {operation && <OperationDialog model={model} operation={operation} />}
      </section>
    );
  },
);
