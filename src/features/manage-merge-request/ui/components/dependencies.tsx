import { useViewModel } from 'mobx-view-model-solid';
import {
  createEffect,
  createResource,
  createSignal,
  For,
  Show,
} from 'solid-js';
import { listDependencies } from '@/shared/api/gitlab/endpoints/merge-requests/management/dependencies';
import { t } from '@/shared/lib/i18n';
import { dependencyError } from '../../model/dependencies';
import { ManageMergeRequestVM } from '../../model/vm';

export function Dependencies(props: { onReady: (ready: boolean) => void }) {
  const model = useViewModel(ManageMergeRequestVM);
  const [items, { refetch }] = createResource(() =>
    model.request
      ? listDependencies(
          model.connection,
          model.project.id,
          model.request.iid,
          model.unmountSignal,
        )
      : Promise.resolve([]),
  );
  createEffect(() => props.onReady(!items.loading && !items.error));
  const [confirm, setConfirm] = createSignal<number>();
  return (
    <>
      <h3 class="font-semibold">{t('mrManage.blockedBy')}</h3>
      <Show
        when={!items.error}
        fallback={
          <p role="alert">
            {dependencyError(items.error)}{' '}
            <button
              type="button"
              class="glass-control rounded px-2"
              onClick={() => void refetch()}
            >
              {t('common.retry')}
            </button>
          </p>
        }
      >
        <Show when={!items.loading} fallback={t('common.loading')}>
          <For
            each={items()}
            fallback={<p class="text-fg-muted">{t('issues.none')}</p>}
          >
            {(block) => (
              <div class="flex items-center justify-between gap-2 break-all">
                <Show
                  when={block.blocking_merge_request}
                  fallback={t('mrManage.hidden')}
                >
                  {(mr) => (
                    <>
                      <a
                        class="text-[var(--glass-accent)]"
                        href={mr().web_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        #{mr().project_id} !{mr().iid} · {mr().title} ·{' '}
                        {mr().state}
                      </a>
                      <button
                        class="glass-control shrink-0 rounded px-2 py-1"
                        type="button"
                        onClick={async () => {
                          if (confirm() !== block.id) {
                            setConfirm(block.id);
                            return;
                          }
                          if (await model.unlink(block.id)) void refetch();
                          setConfirm(undefined);
                        }}
                      >
                        {t(
                          confirm() === block.id
                            ? 'mrManage.unlinkConfirm'
                            : 'mrManage.unlink',
                        )}
                      </button>
                    </>
                  )}
                </Show>
              </div>
            )}
          </For>
          <label>
            {t('mrManage.direction')}
            <select name="direction">
              <option value="blockedBy">{t('mrManage.blockedBy')}</option>
              <option value="blocks">{t('mrManage.blocks')}</option>
            </select>
          </label>
          <label>
            {t('mrManage.reference')}
            <input required name="reference" placeholder="!42" />
          </label>
        </Show>
      </Show>
    </>
  );
}
