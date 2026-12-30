import { useViewModel } from 'mobx-view-model-solid';
import { createUniqueId, onCleanup, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { FilesPageVM } from '../../../model/vm';
import { DialogContent } from './dialog-content';
import { DialogHead } from './dialog-head';
import './remote.css';

export const RemoteDialog = () => {
  const model = useViewModel(FilesPageVM);
  const ops = model.operations;
  const id = createUniqueId();
  let caller: HTMLElement | null = null;
  const show = (node: HTMLDialogElement | null) => {
    if (!node || node.open) return;
    if (!caller && document.activeElement instanceof HTMLElement)
      caller = document.activeElement;
    node.showModal();
    if (window.matchMedia('(pointer: coarse)').matches) return;
    node
      .querySelector<HTMLElement>('[data-initial-focus]')
      ?.focus({ preventScroll: true });
  };
  onCleanup(() => {
    caller = null;
  });
  return (
    <Show when={ops.mode} keyed>
      {(mode) => {
        let field: HTMLElement | null = null;
        const keep = (button: HTMLButtonElement) => {
          queueMicrotask(() => button.focus());
          onCleanup(() => {
            queueMicrotask(() => {
              if (ops.discarding || !field?.isConnected) return;
              field.focus({ preventScroll: true });
            });
          });
        };
        onCleanup(() => {
          queueMicrotask(() => {
            if (ops.mode) return;
            caller?.focus({ preventScroll: true });
            caller = null;
          });
        });
        return (
          <GlassDialog
            ref={show}
            className="gh-dialog repository-remote"
            data-mode={mode}
            aria-labelledby={id}
            closeOnBackdrop={!ops.writing && !ops.dirty}
            onFocusIn={(event) => {
              const target = event.target;
              if (target instanceof HTMLElement && target.closest('fieldset'))
                field = target;
            }}
            onCancel={(event) => {
              event.preventDefault();
              ops.dismiss();
            }}
            onClose={(event) => {
              // Programmatic close() bypasses the native cancel event.
              const node = event.currentTarget;
              if (!node.isConnected || ops.mode !== mode) return;
              if ((ops.dirty || ops.writing) && !node.open) node.showModal();
              ops.dismiss();
            }}
          >
            <DialogHead id={id} mode={mode} />
            <Show when={ops.error != null}>
              <p role="alert" class="gh-error repository-remote-status">
                {ops.error instanceof Error
                  ? ops.error.message
                  : t('common.couldNotCompleteTheAction')}
              </p>
            </Show>
            <Show when={ops.busy}>
              <p role="status" class="gh-hint repository-remote-status">
                {ops.writing ? t('common.saving') : t('common.loading')}
              </p>
            </Show>
            <Show when={ops.discarding}>
              <div role="alert" class="gh-dialog-foot repository-discard">
                <span class="me-auto">{t('files.discardDraft')}</span>
                <button
                  type="button"
                  class="gh-btn"
                  ref={keep}
                  onClick={ops.dismiss}
                >
                  {t('files.keepEditing')}
                </button>
                <button
                  type="button"
                  class="gh-btn gh-btn-danger"
                  onClick={ops.discard}
                >
                  {t('files.discard')}
                </button>
              </div>
            </Show>
            <DialogContent mode={mode} />
          </GlassDialog>
        );
      }}
    </Show>
  );
};
