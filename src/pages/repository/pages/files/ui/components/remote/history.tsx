import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { FilesPageVM } from '../../../model/vm';
import { Commits } from './commits';

export const History = () => {
  const model = useViewModel(FilesPageVM);
  const ops = model.operations;
  const attribution = createMemo(() => {
    let index = 0;
    return ops.blame?.map((group) => ({
      ...group,
      numbers: group.lines.map(() => ++index).join('\n'),
    }));
  });
  return (
    <div class="gh-dialog-body">
      <Commits items={ops.history} />
      <Show
        when={
          ops.mode === 'history' &&
          !ops.busy &&
          !ops.error &&
          !ops.history.length
        }
      >
        <p class="gh-hint">{t('files.noCommitsFound')}</p>
      </Show>
      <Show when={ops.hasMore}>
        <button
          type="button"
          class="gh-btn mt-3 w-full"
          disabled={ops.busy}
          onClick={() => void ops.loadMore()}
        >
          {t('environments.loadMore')}
        </button>
      </Show>
      <Show when={attribution()}>
        {(groups) => (
          <div class="repository-blame">
            <For
              each={groups()}
              fallback={<p class="gh-hint">{t('files.noCommitsFound')}</p>}
            >
              {(group) => (
                <div class="repository-blame-group">
                  <button
                    type="button"
                    title={group.commit.title}
                    onClick={() => {
                      ops.close();
                      model.commitsModel.selectCommit(group.commit);
                    }}
                  >
                    <code class="text-fg-link">{group.commit.short_id}</code>
                    <span class="truncate">{group.commit.author_name}</span>
                  </button>
                  <pre aria-hidden="true" class="repository-blame-lines">
                    {group.numbers}
                  </pre>
                  <pre>{group.lines.join('\n')}</pre>
                </div>
              )}
            </For>
          </div>
        )}
      </Show>
    </div>
  );
};
