import { withViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { LoadingState } from '@/shared/ui/loading-state/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { MergeRequestPageVM } from '../model/vm';
import { MergeRequestDetail } from './components/merge-request-detail';

export const MergeRequestPage = withViewModel(
  MergeRequestPageVM,
  ({ model }) => {
    const detailView = model.mrInfo.detailView;
    const showRefresh = Boolean(
      detailView && !model.mrInfo.connectionFailed && model.mrInfo.isRefreshing,
    );
    return (
      <section
        className={showRefresh ? '[--mr-back-to-top-offset:48px]' : undefined}
      >
        {model.mrInfo.notCached && (
          <StatusMessage>{t('connection.notCached')}</StatusMessage>
        )}
        {!model.mrInfo.notCached && model.mrInfo.isLoading && !detailView && (
          <LoadingState>{t('review.loadingMergeRequest')}</LoadingState>
        )}

        {model.mrInfo.showLoadError && (
          <StatusMessage error>{model.mrInfo.errorMessage}</StatusMessage>
        )}

        {detailView && (
          <MergeRequestDetail
            key={`${model.globals.stores.settings.activeId}/${detailView.mergeRequest.id}`}
          />
        )}

        {showRefresh && (
          <div className="pointer-events-none fixed right-[calc(16px+var(--app-safe-right))] bottom-[calc(16px+var(--workbench-footer-height))] z-50 rounded-full border border-slate-200 bg-canvas-overlay p-2 shadow-lg dark:border-slate-700">
            <div
              className="size-5 rounded-full border-2 border-brand border-r-transparent motion-safe:animate-spin"
              role="status"
              aria-label={t('review.refreshingMergeRequest')}
            />
          </div>
        )}
      </section>
    );
  },
);
