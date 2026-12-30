import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { getLocale, t } from '@/shared/lib/i18n';
import {
  ChevronLeft,
  ChevronRight,
  CodeCommit,
} from '@/shared/lib/solid/icons';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { GitOverviewVM } from '../../../model/vm';

export function ComparisonCommits() {
  const state = useViewModel(GitOverviewVM).comparison;
  const page = () => state.request?.page ?? 1;
  return (
    <div class="local-compare-history">
      <div class="local-compare-pages">
        <p class="gh-hint min-w-0 flex-1 [overflow-wrap:anywhere]">
          {t('sync.rangeHint', {
            from: state.labels[0]?.name,
            to: state.labels[1]?.name,
          })}
        </p>
        {state.pages > 1 && (
          <div class="flex items-center gap-1">
            <button
              class="gh-btn gh-btn-sm gh-btn-icon"
              type="button"
              aria-label={t('analytics.previousPage')}
              data-compare-prev
              disabled={page() === 1}
              onClick={() => void state.setPage(page() - 1)}
            >
              <ChevronLeft aria-hidden="true" />
            </button>
            <span class="gh-hint px-2">
              {page()} / {state.pages}
            </span>
            <button
              class="gh-btn gh-btn-sm gh-btn-icon"
              type="button"
              aria-label={t('analytics.nextPage')}
              data-compare-next
              disabled={page() === state.pages}
              onClick={() => void state.setPage(page() + 1)}
            >
              <ChevronRight aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      <div class="local-compare-list">
        <For
          each={state.result?.commits}
          fallback={
            <p class="gh-hint p-6 text-center" data-compare-empty>
              {t('sync.compareNoCommits')}
            </p>
          }
        >
          {(item) => (
            <div
              class="local-compare-commit"
              data-current={state.request?.commit === item.sha}
            >
              <button
                type="button"
                class="min-w-0 flex-1 cursor-pointer py-3 text-left"
                data-compare-commit={item.sha}
                onClick={() => void state.showCommit(item.sha)}
              >
                <span class="flex min-w-0 items-start gap-2 font-medium text-sm">
                  <CodeCommit
                    className="mt-0.5 size-4 shrink-0 text-fg-muted"
                    aria-hidden="true"
                  />
                  <span class="wrap-anywhere">
                    {item.subject || item.sha.slice(0, 8)}
                  </span>
                </span>
                <span class="git-subline ms-6 flex-wrap">
                  <code>{item.sha.slice(0, 8)}</code>
                  <span class="wrap-anywhere">{item.author}</span>
                  <time dateTime={item.date} title={item.date}>
                    {new Date(item.date).toLocaleDateString(getLocale(), {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </time>
                </span>
              </button>
              <CopyButton
                iconOnly
                label={t('environments.copySha')}
                value={item.sha}
                className="gh-btn gh-btn-icon gh-btn-sm gh-btn-quiet shrink-0"
              />
            </div>
          )}
        </For>
      </div>
    </div>
  );
}
