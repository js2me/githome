import { withPropsViewModel } from 'mobx-view-model-solid';
import {
  createEffect,
  createSignal,
  createUniqueId,
  on,
  onCleanup,
  Show,
} from 'solid-js';
import { Portal } from 'solid-js/web';
import { t } from '@/shared/lib/i18n';
import { protectFormHistory } from '@/shared/lib/navigation/model/form-history';
import { ArrowsRotateRight, Clock } from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { TimeTrackingVM } from '../model/vm';
import { TimeEditor } from './components/editor';
import { TimeReportView } from './components/report';
import { TimeTotals } from './components/totals';
import './time.css';

export const TimeTracking = withPropsViewModel(TimeTrackingVM, (props) => {
  const { model } = props;
  const title = createUniqueId();
  const [discard, setDiscard] = createSignal(false);
  const report = () => model.pane === 'report';
  const opener = document.activeElement;
  const returnTo =
    opener?.closest('details')?.querySelector('summary') ?? opener;
  let body!: HTMLDivElement;
  let backButton: HTMLButtonElement | undefined;
  let leave: (() => void) | undefined;
  let focus: HTMLElement | undefined;
  let position = 0;
  const restore = () => {
    setDiscard(false);
    queueMicrotask(() => {
      if (focus?.isConnected) focus.focus();
    });
  };
  const confirm = (next?: () => void) => {
    if (discard()) return;
    focus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : undefined;
    leave = next;
    setDiscard(true);
  };
  const close = () => {
    if (model.writing) return;
    if (discard()) return restore();
    if (model.dirty) return confirm();
    model.back();
  };
  const watch = protectFormHistory({
    history: model.globals.history,
    dirty: () => model.dirty,
    busy: () => model.writing,
    writing: () => model.writing,
    confirm,
    close: props.onClose,
  });
  onCleanup(() =>
    queueMicrotask(() => {
      if (
        returnTo instanceof HTMLElement &&
        returnTo.isConnected &&
        document.activeElement === document.body
      )
        returnTo.focus({ preventScroll: true });
    }),
  );
  createEffect(
    on(
      report,
      (summary) => {
        if (!body) return;
        if (!summary) position = body.scrollTop;
        queueMicrotask(() => {
          if (body.isConnected) body.scrollTop = summary ? position : 0;
          if (
            !summary &&
            (model.pane === 'delete' || model.pane === 'resetEstimate')
          )
            backButton?.focus({ preventScroll: true });
        });
      },
      { defer: true },
    ),
  );
  const submitLabel = () =>
    model.writing
      ? t('common.loading')
      : model.pane === 'estimate'
        ? t('common.save')
        : t(model.title);

  return (
    <Portal>
      <GlassDialog
        ref={(node) => {
          if (node && !node.open) node.showModal();
        }}
        className="gh-dialog mr-time-dialog"
        aria-labelledby={title}
        data-time-dialog
        closeOnBackdrop={false}
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
        onClose={(event) => {
          // Chromium can dispatch a non-cancelable cancel on repeated Escape.
          // Only leaving the report unmounts the dialog. An editor or pending
          // confirmation must remain visible until the user decides.
          const dialog = event.currentTarget;
          if (dialog.isConnected && !dialog.open) dialog.showModal();
        }}
      >
        <header class="gh-dialog-head">
          <div class="min-w-0">
            <h2
              class="gh-dialog-title flex items-center gap-2"
              aria-live="polite"
              id={title}
            >
              <Clock aria-hidden="true" className="size-5 shrink-0" />
              {t(model.title)}
            </h2>
            <p class="gh-hint mt-1 truncate" title={model.scope.path}>
              {model.scope.path} !{model.scope.iid}
            </p>
          </div>
          <Show when={report()}>
            <button
              type="button"
              class="gh-btn gh-btn-icon gh-btn-quiet"
              aria-label={t('pipelines.refresh')}
              title={t('pipelines.refresh')}
              data-time-refresh
              onClick={() => void model.load()}
              disabled={!model.online || model.busy}
            >
              <ArrowsRotateRight aria-hidden="true" />
            </button>
          </Show>
        </header>
        <form
          onInput={watch}
          onSubmit={(event) => {
            event.preventDefault();
            if (!discard()) void model.submit();
          }}
        >
          <div class="gh-dialog-body" ref={body} aria-busy={model.busy}>
            <TimeTotals />
            <Show when={report()} fallback={<TimeEditor />}>
              <TimeReportView />
            </Show>
            <Show when={model.loading}>
              <p role="status" class="gh-hint">
                {t('common.loading')}
              </p>
            </Show>
          </div>
          {model.notice && (
            <p class="mr-time-status" role="status" data-time-notice>
              {t(model.notice)}
            </p>
          )}
          {(model.error || !model.online) && (
            <p class="gh-error mr-time-status" role="alert">
              {t(
                !model.current
                  ? 'mrTime.changed'
                  : !model.online
                    ? 'connection.offline'
                    : model.error!,
              )}
            </p>
          )}
          <footer class="gh-dialog-foot">
            <Show
              when={!discard()}
              fallback={
                <>
                  <span class="me-auto" role="alert">
                    {t('mrManage.discardHint')}
                  </span>
                  <button
                    type="button"
                    class="gh-btn"
                    onClick={restore}
                    ref={(el) => queueMicrotask(() => el.focus())}
                  >
                    {t('mrManage.keep')}
                  </button>
                  <button
                    type="button"
                    class="gh-btn gh-btn-danger"
                    data-time-discard
                    onClick={() => {
                      setDiscard(false);
                      (leave ?? model.back)();
                    }}
                  >
                    {t('mrManage.discard')}
                  </button>
                </>
              }
            >
              <button
                type="button"
                class="gh-btn"
                data-time-back
                ref={backButton}
                disabled={model.writing}
                onClick={close}
              >
                {t(
                  report()
                    ? 'common.close'
                    : model.blocked
                      ? 'pipelines.refresh'
                      : 'common.cancel',
                )}
              </button>
              <Show when={!report() && !model.blocked}>
                <button
                  type="submit"
                  disabled={!model.canSubmit}
                  data-time-submit
                  class="gh-btn"
                  classList={{
                    'gh-btn-primary': !model.danger,
                    'gh-btn-danger': model.danger,
                  }}
                >
                  {submitLabel()}
                </button>
              </Show>
            </Show>
          </footer>
        </form>
      </GlassDialog>
    </Portal>
  );
});
