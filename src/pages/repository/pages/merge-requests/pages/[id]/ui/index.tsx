import { withViewModel } from 'mobx-view-model-solid';
import { createMemo, For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { LoadingState } from '@/shared/ui/loading-state/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { MergeRequestPageVM } from '../model/vm';
import { MergeRequestDetail } from './components/merge-request-detail';
export const MergeRequestPage = withViewModel(
  MergeRequestPageVM,
  ({ model }) => {
    const showRefresh = createMemo(() =>
      Boolean(
        model.mrInfo.detailView &&
          !model.mrInfo.connectionFailed &&
          model.mrInfo.isRefreshing,
      ),
    );
    return (
      <section
        class={showRefresh() ? '[--mr-back-to-top-offset:48px]' : undefined}
      >
        {model.mrInfo.notCached && (
          <StatusMessage>{t('connection.notCached')}</StatusMessage>
        )}
        {!model.mrInfo.notCached &&
          model.mrInfo.isLoading &&
          !model.mrInfo.detailView && (
            <LoadingState>{t('review.loadingMergeRequest')}</LoadingState>
          )}

        {model.mrInfo.showLoadError && (
          <StatusMessage error>{model.mrInfo.errorMessage}</StatusMessage>
        )}

        {model.mrInfo.detailView && (
          <For
            each={[
              `${model.globals.stores.settings.activeId}/${model.mrInfo.detailView.mergeRequest.id}`,
            ]}
          >
            {() => <MergeRequestDetail />}
          </For>
        )}

        {showRefresh() && (
          <div class="pointer-events-none fixed right-[calc(16px+var(--app-safe-right))] bottom-[calc(16px+var(--workbench-footer-height))] z-50 rounded-full border border-slate-200 bg-canvas-overlay p-2 shadow-lg dark:border-slate-700">
            <div
              class="size-5 rounded-full border-2 border-brand border-r-transparent motion-safe:animate-spin"
              role="status"
              aria-label={t('review.refreshingMergeRequest')}
            />
          </div>
        )}
      </section>
    );
  },
);
