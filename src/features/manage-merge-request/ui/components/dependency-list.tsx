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

export function DependencyList(props: {
  reverse?: boolean;
  onReady?: (ready: boolean) => void;
}) {
  const model = useViewModel(ManageMergeRequestVM);
  const [items, { refetch }] = createResource(() =>
    model.request
      ? listDependencies(
          model.connection,
          model.project.id,
          model.request.iid,
          model.unmountSignal,
          props.reverse,
        )
      : Promise.resolve([]),
  );
  createEffect(() => props.onReady?.(!items.loading && !items.error));
  const [confirm, setConfirm] = createSignal<number>();
  return (
    <section class="grid gap-2">
      <h3 class="font-semibold">
        {t(props.reverse ? 'mrManage.blocks' : 'mrManage.blockedBy')}
      </h3>
      <Show
        when={!items.error}
        fallback={
          <p role="alert" class="gh-error">
            {dependencyError(items.error)}{' '}
            <button
              type="button"
              class="gh-btn gh-btn-sm"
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
              <div class="flex flex-wrap items-center justify-between gap-2">
                <Show
                  when={
                    props.reverse
                      ? block.blocked_merge_request
                      : block.blocking_merge_request
                  }
                  fallback={t('mrManage.hidden')}
                >
                  {(mr) => (
                    <>
                      <a
                        class="wrap-anywhere min-w-0 flex-1 basis-40 text-[var(--glass-accent)]"
                        href={mr().web_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        #{mr().project_id} !{mr().iid} · {mr().title} ·{' '}
                        {mr().state}
                      </a>
                      {/* DELETE requires update access on the blocked MR and read access on the blocker. */}
                      <Show
                        when={
                          !props.reverse &&
                          model.payload.canEditDependencies !== false
                        }
                      >
                        <button
                          class="gh-btn gh-btn-sm gh-btn-danger"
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
                      </Show>
                    </>
                  )}
                </Show>
              </div>
            )}
          </For>
        </Show>
      </Show>
    </section>
  );
}
