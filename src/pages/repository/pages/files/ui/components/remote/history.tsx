import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { getLocale, t } from '@/shared/lib/i18n';
import type { RepositoryCommit } from '@/shared/lib/repository-files/contracts';
import { FilesPageVM } from '../../../model/vm';
export const History = () => {
  const model = useViewModel(FilesPageVM);
  const ops = model.operations;
  const select = (commit: RepositoryCommit) => {
    ops.close();
    model.commitsModel.selectCommit(commit);
  };
  return (
    <div class="grid min-w-0 gap-2">
      <For each={ops.history}>
        {(commit) => (
          <button
            type="button"
            class="grid gap-1 rounded-md p-2 text-left hover:bg-brand-tint"
            onClick={() => select(commit)}
          >
            <span class="wrap-anywhere font-semibold">{commit.title}</span>
            <span class="text-fg-muted text-xs">
              {commit.short_id} · {commit.author_name} ·{' '}
              {new Date(commit.committed_date).toLocaleString(getLocale())}
            </span>
          </button>
        )}
      </For>
      {ops.mode === 'history' &&
        !ops.busy &&
        !ops.error &&
        !ops.history.length && <p>{t('files.noCommitsFound')}</p>}
      {ops.hasMore && (
        <button
          class="glass-control rounded-md px-3 py-2"
          type="button"
          disabled={ops.busy}
          onClick={() => void ops.loadMore()}
        >
          {t('environments.loadMore')}
        </button>
      )}
      <Show when={ops.blame}>
        {(groups) => (
          <div class="overflow-auto font-mono text-xs">
            <For each={groups()}>
              {(group) => (
                <div class="flex items-start gap-3 border-current/10 border-b py-1">
                  <button
                    class="sticky left-0 grid w-40 shrink-0 bg-canvas-overlay px-2 text-left text-fg-link hover:underline"
                    title={group.commit.title}
                    type="button"
                    onClick={() => select(group.commit)}
                  >
                    <span class="truncate">
                      {group.commit.short_id} · {group.commit.author_name}
                    </span>
                  </button>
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
