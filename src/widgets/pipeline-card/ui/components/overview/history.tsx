import { t } from '@/shared/lib/i18n';
import type { PipelineRunItem } from '../../../model/commits/history-run';
import { PipelineHistoryRun } from './history-run';
export const PipelineHistory = (_props: {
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
      class="pipeline-manager-history"
      aria-label={t('pipelines.runHistory')}
    >
      <h3>{t('pipelines.runHistory')}</h3>
      <div class="pipeline-manager-history-scroll">
        {_props.loading && <p role="status">{t('common.loading')}</p>}
        {_props.error && (
          <p role="alert">{t('pipelines.couldNotLoadAllPipelines')}</p>
        )}
        <ul>
          {_props.items.map((item) => (
            <PipelineHistoryRun
              item={item}
              selected={item.key === _props.selection}
            />
          ))}
        </ul>
        {_props.hasMore && (
          <button
            type="button"
            class="glass-control rounded-md px-2.5 py-1.5 text-xs"
            disabled={_props.refreshing}
            onClick={_props.onLoadMore}
          >
            {t('home.showMore')}
          </button>
        )}
      </div>
    </nav>
  );
};
