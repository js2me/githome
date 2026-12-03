import { observer } from 'mobx-react-lite';
import { PipelineStatus } from '@/entities/gitlab-pipelines';
import { t } from '@/shared/lib/i18n';
import type { PipelineRunItem } from './section';

export const PipelineHistory = observer(
  ({
    items,
    selection,
    loading,
    error,
    hasMore,
    refreshing,
    onLoadMore,
  }: {
    items: readonly PipelineRunItem[];
    selection?: string;
    loading: boolean;
    error: boolean;
    hasMore: boolean;
    refreshing: boolean;
    onLoadMore: () => void;
  }) => {
    return (
      <nav
        className="pipeline-manager-history"
        aria-label={t('pipelines.runHistory')}
      >
        <h3>{t('pipelines.runHistory')}</h3>
        <div className="pipeline-manager-history-scroll">
          {loading && <p role="status">{t('common.loading')}</p>}
          {error && (
            <p role="alert">{t('pipelines.couldNotLoadAllPipelines')}</p>
          )}
          <ul>
            {items.map(({ id, key, name, status, sha, open }) => {
              const ref = sha?.slice(0, 8);
              return (
                <li key={key}>
                  <button
                    type="button"
                    data-pipeline-id={id}
                    aria-current={key === selection ? 'true' : undefined}
                    onClick={open}
                  >
                    <span className="pipeline-manager-run-line">
                      <span className="font-mono font-semibold">#{id}</span>
                      <PipelineStatus status={status} />
                    </span>
                    <span className="pipeline-manager-run-line pipeline-manager-run-info">
                      <span>{name}</span>
                      {ref && (
                        <span className="truncate font-mono" title={sha}>
                          {ref}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {hasMore && (
            <button
              type="button"
              className="glass-control rounded-md px-2.5 py-1.5 text-xs"
              disabled={refreshing}
              onClick={onLoadMore}
            >
              {t('home.showMore')}
            </button>
          )}
        </div>
      </nav>
    );
  },
);
