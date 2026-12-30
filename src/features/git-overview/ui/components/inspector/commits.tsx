import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import {
  ArrowDown,
  ArrowRightArrowLeft,
  ArrowUp,
} from '@/shared/lib/solid/icons';
import { canFetch } from '../../../model/list';
import { GitOverviewVM } from '../../../model/vm';
import { CommitLine } from './commit-line';

export function LocalCommits() {
  const model = useViewModel(GitOverviewVM);
  const row = () => model.inspected!;
  const state = () => row().snapshot!;
  return (
    <div class="git-commits">
      <h3>{t('sync.latest')}</h3>
      <Show
        when={state().latest}
        fallback={<p class="gh-hint">{t('localCopies.noCommits')}</p>}
      >
        {(text) => <CommitLine text={text()} />}
      </Show>
      <Show
        when={state().upstream}
        fallback={<p class="gh-hint mt-3">{t('sync.unknown')}</p>}
      >
        {(upstream) => (
          <>
            <div class="git-delta">
              <h3>
                <ArrowDown aria-hidden="true" className="size-4" />
                {t('sync.incoming')} {upstream().behind}
              </h3>
              <h3>
                <ArrowUp aria-hidden="true" className="size-4" />
                {t('sync.outgoing')} {upstream().ahead}
              </h3>
            </div>
            {model.comparison.supported &&
              (!!upstream().behind || !!upstream().ahead) && (
                <button
                  type="button"
                  class="gh-btn gh-btn-sm my-2"
                  data-git-compare="upstream"
                  disabled={model.busy}
                  onClick={() =>
                    void model.comparison.open(row(), {
                      kind: 'upstream',
                      sha: upstream().sha,
                    })
                  }
                >
                  <ArrowRightArrowLeft aria-hidden="true" />
                  {t('sync.viewChanges')}
                </button>
              )}
            {upstream().behind > 5 && (
              <p class="gh-hint">{t('sync.lastFive')}</p>
            )}
            <For
              each={upstream().incoming}
              fallback={<p class="gh-hint mt-2">{t('sync.noIncoming')}</p>}
            >
              {(text) => <CommitLine text={text} />}
            </For>
          </>
        )}
      </Show>
      {canFetch(row()) && !row().fetched && (
        <p class="gh-hint mt-4">{t('sync.statusOnly')}</p>
      )}
    </div>
  );
}
