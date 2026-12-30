import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ArrowRightArrowLeft, CodeFork } from '@/shared/lib/solid/icons';
import { GitOverviewVM } from '../../../model/vm';

export function ComparisonRange() {
  const state = useViewModel(GitOverviewVM).comparison;
  return (
    <div class="local-compare-range">
      <div class="local-compare-refs">
        <Show when={state.labels[0]}>
          {(from) => (
            <div title={`${from().name} · ${from().sha}`}>
              <CodeFork className="size-3.5 shrink-0" aria-hidden="true" />
              <code class="truncate">{from().name}</code>
              <span>{from().sha.slice(0, 8)}</span>
            </div>
          )}
        </Show>
        <button
          type="button"
          class="gh-btn gh-btn-icon gh-btn-quiet shrink-0"
          title={t('files.swap')}
          aria-label={t('files.swap')}
          data-compare-reverse
          onClick={() => void state.reverse()}
        >
          <ArrowRightArrowLeft aria-hidden="true" />
        </button>
        <Show when={state.labels[1]}>
          {(to) => (
            <div title={`${to().name} · ${to().sha}`}>
              <CodeFork className="size-3.5 shrink-0" aria-hidden="true" />
              <code class="truncate">{to().name}</code>
              <span>{to().sha.slice(0, 8)}</span>
            </div>
          )}
        </Show>
      </div>
      <div class="local-compare-mode">
        <label
          class="inline-flex cursor-pointer items-center gap-2 text-[13px]"
          title={t('files.straight')}
        >
          <input
            type="checkbox"
            class="accent-brand"
            data-compare-straight
            checked={!!state.request?.straight}
            onChange={(e) => void state.direct(e.currentTarget.checked)}
          />
          {t('sync.compareDirect')}
        </label>
        {!state.request?.straight && !state.request?.commit && (
          <p class="gh-hint" title={state.result?.base ?? ''}>
            {state.result?.base
              ? t('sync.compareMergeBase') +
                ' · ' +
                state.result.base.slice(0, 8)
              : t('sync.compareBase')}
          </p>
        )}
      </div>
    </div>
  );
}
