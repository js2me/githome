import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { GitDiff } from '@/shared/ui/git-diff/ui';
import { FilesPageVM } from '../../../model/vm';

const input = 'glass-input min-w-0 rounded-md px-3 py-2 font-mono';
export const Compare = () => {
  const model = useViewModel(FilesPageVM);
  const ops = model.operations;
  const to = ops.target?.name ?? model.ref;
  const from = model.ref === to ? model.defaultBranch : model.ref;
  return (
    <div class="grid min-w-0 gap-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          void ops.compare(
            String(data.get('from')),
            String(data.get('to')),
            data.has('straight'),
          );
        }}
      >
        <fieldset class="grid min-w-0 gap-3 sm:grid-cols-2" disabled={ops.busy}>
          <label class="grid gap-1">
            {t('files.from')}
            <input name="from" required class={input} value={from ?? ''} />
          </label>
          <label class="grid gap-1">
            {t('files.to')}
            <input name="to" required class={input} value={to ?? ''} />
          </label>
          <label class="flex items-center gap-2 text-xs">
            <input type="checkbox" name="straight" />
            {t('files.straight')}
          </label>
          <button
            class="glass-control justify-self-end rounded-md px-3 py-2"
            type="submit"
          >
            {t('files.compare')}
          </button>
        </fieldset>
      </form>
      <Show when={ops.comparison}>
        {(result) => (
          <>
            {result().compare_timeout && (
              <p role="alert">{t('files.partialDiff')}</p>
            )}
            <div class="grid max-h-48 gap-1 overflow-auto">
              <For each={result().commits}>
                {(commit) => (
                  <button
                    type="button"
                    class="truncate text-left text-fg-link hover:underline"
                    onClick={() => {
                      ops.close();
                      model.commitsModel.selectCommit(commit);
                    }}
                  >
                    {commit.short_id} · {commit.title} · {commit.author_name}
                  </button>
                )}
              </For>
            </div>
            {result().diffs.length ? (
              <GitDiff
                changes={result().diffs}
                discussions={[]}
                canComment={false}
                isSubmittingComment={false}
                submitCommentError={null}
                onAddComment={async () => false}
                onClearSubmitError={() => undefined}
              />
            ) : (
              !result().compare_timeout && <p>{t('files.noChanges')}</p>
            )}
          </>
        )}
      </Show>
    </div>
  );
};
