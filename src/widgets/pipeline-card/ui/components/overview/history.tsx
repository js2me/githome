import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import type { PipelineRunItem } from '../../../model/commits/history-run';
import { PipelineHistoryRun } from './history-run';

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
            {items.map((item) => (
              <PipelineHistoryRun
                key={item.key}
                item={item}
                selected={item.key === selection}
              />
            ))}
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
