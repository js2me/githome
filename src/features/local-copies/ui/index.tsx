import { withPropsViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { Portal } from 'solid-js/web';
import { t } from '@/shared/lib/i18n';
import { Folder, Plus, Xmark } from '@/shared/lib/solid/icons';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { checkoutLabel } from '../model/context';
import { LocalCopiesVM } from '../model/vm';
import { CloneMenu } from './components/clone-menu';
import { ForgetCopyDialog } from './components/forget-copy-dialog';
export const LocalCopies = withPropsViewModel(LocalCopiesVM, ({ model }) => {
  return (
    <>
      <Show when={model.addresses.length || model.canClone}>
        <Portal mount={model.payload.toolbar}>
          <CloneMenu />
        </Portal>
      </Show>
      <Show when={model.native}>
        <section
          class="glass-panel min-w-0 rounded-lg"
          aria-label={t('localCopies.title')}
        >
          <header class="flex items-center justify-between gap-3 border-[var(--glass-border)] border-b px-4 py-2.5">
            <h3 class="flex items-center gap-2 font-semibold text-sm">
              <Folder className="size-4 text-fg-muted" aria-hidden="true" />
              {t('localCopies.title')}
            </h3>
            <div class="flex flex-wrap justify-end gap-1.5">
              {model.canClone && (
                <button
                  class="glass-control rounded-md px-2 py-1 text-xs"
                  type="button"
                  disabled={model.busy}
                  onClick={model.clone}
                >
                  {t(
                    model.cloning ? 'localCopies.cloning' : 'localCopies.clone',
                  )}
                </button>
              )}
              <button
                class="glass-control inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs"
                type="button"
                disabled={model.busy}
                onClick={model.add}
              >
                <Plus className="size-3" aria-hidden="true" />
                {t('localCopies.add')}
              </button>
            </div>
          </header>
          <div class="grid gap-2 p-3">
            {model.error && <StatusMessage error>{model.error}</StatusMessage>}
            {model.loadingMessage && (
              <StatusMessage>{model.loadingMessage}</StatusMessage>
            )}
            {!model.busy && !model.rows.length && !model.error && (
              <p class="px-1 text-fg-muted text-sm">{t('localCopies.empty')}</p>
            )}
            {model.rows.map(({ entry, checkout, requests, error }) => (
              <div class="flex min-w-0 items-start gap-1">
                <button
                  type="button"
                  disabled={model.busy}
                  onClick={() => void model.openEntry(entry)}
                  class="glass-control grid min-w-0 flex-1 gap-1 rounded-md p-2 text-start text-sm"
                >
                  <span class="truncate font-mono text-xs" title={entry.path}>
                    {entry.path}
                  </span>
                  {checkout && (
                    <span class="truncate text-fg-muted text-xs">
                      {checkoutLabel(checkout.branch, checkout.head)}
                    </span>
                  )}
                  {requests?.length === 1 && (
                    <span
                      class="truncate text-xs"
                      title={requests[0].title}
                    >{`!${requests[0].iid} · ${requests[0].title}`}</span>
                  )}
                  {(requests?.length ?? 0) > 1 && (
                    <span class="text-xs">
                      {t('localCopies.multipleRequests')}
                    </span>
                  )}
                  {error && <span class="text-fg-muted text-xs">{error}</span>}
                </button>
                <button
                  type="button"
                  disabled={model.busy}
                  onClick={() => model.requestForget(entry)}
                  class="glass-control grid size-7 shrink-0 place-items-center rounded-md"
                  title={t('localCopies.forget')}
                  aria-label={t('localCopies.forget')}
                >
                  <Xmark className="size-3" aria-hidden="true" />
                </button>
              </div>
            ))}
            {model.choices && (
              <div class="grid gap-2 rounded-md border border-[var(--glass-border)] p-2 text-sm">
                {model.choices.error ? (
                  <StatusMessage error>{model.choices.error}</StatusMessage>
                ) : (
                  <p>{t('localCopies.multipleRequests')}</p>
                )}
                {model.choices.requests?.map((request) => (
                  <button
                    type="button"
                    class="glass-control rounded-md p-2 text-start text-xs"
                    onClick={() => {
                      const id = model.choices?.entry.id;
                      if (id) model.openRequest(request, id);
                    }}
                  >
                    {`!${request.iid} · ${request.title}`}
                  </button>
                ))}
                <div class="flex gap-2">
                  {model.choices.checkout && (
                    <button
                      type="button"
                      class="glass-control rounded-md px-2 py-1 text-xs"
                      onClick={() =>
                        model.choices &&
                        void model.openFiles(model.choices.entry)
                      }
                    >
                      {t('localCopies.openFiles')}
                    </button>
                  )}
                  <button
                    type="button"
                    class="glass-control rounded-md px-2 py-1 text-xs"
                    onClick={model.dismissChoices}
                  >
                    {t('common.close')}
                  </button>
                </div>
              </div>
            )}
          </div>
          <ForgetCopyDialog />
        </section>
      </Show>
    </>
  );
});
