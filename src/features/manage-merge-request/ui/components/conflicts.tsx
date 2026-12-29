import { useViewModel } from 'mobx-view-model-solid';
import { createEffect, createResource, For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ManageMergeRequestVM } from '../../model/vm';

export function Conflicts(props: { onReady: (ready: boolean) => void }) {
  const model = useViewModel(ManageMergeRequestVM);
  const [snapshot] = createResource(() => model.loadConflicts());
  createEffect(() =>
    props.onReady(!snapshot.loading && !snapshot.error && !!snapshot()),
  );
  return (
    <>
      <p>
        {t('mrManage.conflictHint', {
          source: model.request?.source_branch,
          target: model.request?.target_branch,
        })}
      </p>
      <a
        class="text-[var(--glass-accent)]"
        href={`${model.request?.web_url}/conflicts`}
        target="_blank"
        rel="noreferrer"
      >
        {t('users.openInGitLab')}
      </a>
      <Show
        when={!snapshot.error}
        fallback={<p role="alert">{t('mrManage.conflictsUnavailable')}</p>}
      >
        <Show when={!snapshot.loading} fallback={t('common.loading')}>
          <For each={snapshot()?.files}>
            {(file) => (
              <label class="break-all">
                {file.ourPath}
                {file.ourPath !== file.theirPath ? ` ← ${file.theirPath}` : ''}
                <textarea
                  wrap="off"
                  spellcheck={false}
                  rows={10}
                  name="resolved"
                  value={file.content}
                />
              </label>
            )}
          </For>
          <label>
            {t('files.message')}
            <input name="message" />
          </label>
        </Show>
      </Show>
    </>
  );
}
