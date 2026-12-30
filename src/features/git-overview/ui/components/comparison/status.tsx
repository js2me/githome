import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { GitOverviewVM } from '../../../model/vm';

export function ComparisonStatus(props: { file?: boolean }) {
  const state = useViewModel(GitOverviewVM).comparison;
  const error = () => (props.file ? state.fileError : state.error);
  const retry = () =>
    props.file && state.file ? state.select(state.file) : state.retry();
  return (
    <div class="min-w-0 p-6 text-center text-sm">
      <Show
        when={error()}
        fallback={
          <p class="gh-hint" role="status" data-compare-loading>
            {t('common.loading')}
          </p>
        }
      >
        <p class="gh-error mb-3" role="alert" data-compare-error>
          {error()}
        </p>
        <button
          class="gh-btn"
          type="button"
          data-compare-retry
          onClick={() => void retry()}
        >
          {t('common.retry')}
        </button>
      </Show>
    </div>
  );
}
