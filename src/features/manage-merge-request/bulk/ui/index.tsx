import { withPropsViewModel } from 'mobx-view-model-solid';
import { createUniqueId, Match, onCleanup, Switch } from 'solid-js';
import { Portal } from 'solid-js/web';
import { t } from '@/shared/lib/i18n';
import { ListCheck, Xmark } from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { BulkEditorVM } from '../model/vm';
import { BulkFields } from './components/fields';
import { BulkRows } from './components/rows';
import '../../ui/dialog.css';
import './bulk.css';

export const BulkEditor = withPropsViewModel(BulkEditorVM, ({ model }) => {
  const title = createUniqueId();
  const queue = model.queue;
  const opener = document.activeElement;
  onCleanup(() =>
    queueMicrotask(() => {
      if (
        opener instanceof HTMLElement &&
        opener.isConnected &&
        document.activeElement === document.body
      )
        opener.focus({ preventScroll: true });
    }),
  );
  return (
    <Portal>
      <GlassDialog
        className="gh-dialog mr-bulk-dialog"
        data-bulk-phase={queue.phase}
        ref={(el) => el?.showModal()}
        aria-labelledby={title}
        closeOnBackdrop={!queue.busy}
        onCancel={(event) => {
          if (queue.busy) {
            event.preventDefault();
            queue.stop();
          }
        }}
        onClose={model.close}
      >
        <header class="gh-dialog-head">
          <h2
            class="gh-dialog-title flex min-w-0 items-center gap-2"
            id={title}
          >
            <ListCheck className="shrink-0" aria-hidden="true" />
            {t(
              queue.phase === 'results'
                ? 'mrBulk.results'
                : queue.phase === 'preview'
                  ? 'mrBulk.preview'
                  : 'mrBulk.title',
            )}
          </h2>
          <button
            type="button"
            class="gh-btn gh-btn-sm"
            aria-label={t('common.close')}
            disabled={queue.busy}
            onClick={model.close}
          >
            <Xmark aria-hidden="true" />
          </button>
        </header>
        <div class="gh-dialog-body bulk-content">
          {queue.phase === 'edit' && <BulkFields />}
          {queue.phase === 'preview' && (
            <p class="gh-hint">{t('mrBulk.previewHint')}</p>
          )}
          {queue.phase === 'results' && (
            <p class="gh-hint" data-bulk-counts role="status">
              {t('mrBulk.counts', queue.counts)}
            </p>
          )}
          <BulkRows />
        </div>
        <footer class="gh-dialog-foot">
          <Switch>
            <Match when={queue.busy}>
              <span
                class="me-auto grid gap-1 font-medium text-sm tabular-nums"
                role="status"
              >
                {t('mrBulk.progress', { done: queue.done, total: queue.total })}
                <progress
                  class="h-1.5 w-full accent-brand"
                  max={queue.total}
                  value={queue.done}
                />
              </span>
              <button
                type="button"
                class="gh-btn"
                data-bulk-stop
                disabled={queue.stopping}
                onClick={queue.stop}
              >
                {t(queue.stopping ? 'mrBulk.stopping' : 'mrBulk.stop')}
              </button>
            </Match>
            <Match when={queue.phase === 'results'}>
              <button
                type="button"
                class="gh-btn gh-btn-primary"
                data-bulk-done
                onClick={model.close}
              >
                {t('common.close')}
              </button>
            </Match>
            <Match when={queue.phase === 'preview'}>
              <button
                type="button"
                class="gh-btn"
                data-bulk-back
                onClick={queue.back}
              >
                {t('mrBulk.back')}
              </button>
              <button
                type="button"
                class="gh-btn gh-btn-primary"
                data-bulk-confirm
                disabled={!queue.ready.length}
                onClick={() => void queue.apply()}
              >
                {t('mrBulk.confirm', { count: queue.ready.length })}
              </button>
            </Match>
            <Match when={queue.phase === 'edit'}>
              <button type="button" class="gh-btn" onClick={model.close}>
                {t('common.cancel')}
              </button>
              <button
                type="button"
                class="gh-btn gh-btn-primary"
                data-bulk-preview
                disabled={!model.canPreview}
                onClick={model.preview}
              >
                {t('mrBulk.preview')}
              </button>
            </Match>
          </Switch>
        </footer>
      </GlassDialog>
    </Portal>
  );
});
