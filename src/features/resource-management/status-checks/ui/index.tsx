import { withPropsViewModel } from 'mobx-view-model-solid';
import {
  createEffect,
  createSignal,
  createUniqueId,
  onCleanup,
  Show,
} from 'solid-js';
import { Portal } from 'solid-js/web';
import { t } from '@/shared/lib/i18n';
import { protectFormHistory } from '@/shared/lib/navigation/model/form-history';
import {
  ArrowRotateLeft,
  CodePullRequestCheck,
} from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { StatusServicesVM } from '../model/vm';
import { ServiceEditor } from './components/editor';
import { ServiceList } from './components/list';
import { ServiceReview } from './components/review';

export const StatusServices = withPropsViewModel(StatusServicesVM, (props) => {
  const model = props.model;
  const title = createUniqueId();
  const opener = document.activeElement;
  let form!: HTMLFormElement;
  const [discard, setDiscard] = createSignal<() => void>();
  const confirm = (next: () => void) => {
    if (!discard()) setDiscard(() => next);
  };
  const check = protectFormHistory({
    history: model.globals.history,
    dirty: () => model.dirty,
    busy: () => model.busy,
    writing: () => model.writing,
    confirm,
    close: props.onClose,
  });
  const close = () => {
    if (model.busy) return;
    if (discard()) setDiscard(undefined);
    else if (!model.review && model.dirty) confirm(model.back);
    else model.back();
  };
  const refresh = () =>
    model.dirty ? confirm(model.refresh) : void model.refresh();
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
  createEffect(() => {
    if (model.loading || model.busy) return;
    const prompt = discard() || model.review;
    const selector = discard()
      ? 'footer button:enabled'
      : model.remove
        ? '[name=confirm-status]'
        : model.review
          ? '[name=trust-service]'
          : model.draft
            ? '[name=service-name]'
            : '[data-status-add]';
    queueMicrotask(() => {
      if (!form?.isConnected) return;
      const body = form.querySelector('.gh-dialog-body');
      if (body) body.scrollTop = 0;
      const focus = form.querySelector<HTMLElement>(
        !prompt ? `[role=alert][tabindex], ${selector}` : selector,
      );
      (
        focus ?? form.querySelector<HTMLElement>('footer button:enabled')
      )?.focus({ preventScroll: true });
    });
  });
  const submitLabel = () =>
    t(
      model.writing
        ? 'common.saving'
        : model.remove
          ? 'management.delete'
          : model.review
            ? 'common.save'
            : 'approvalDefaults.next',
    );
  return (
    <Portal>
      <GlassDialog
        className="gh-dialog status-services w-[34rem] overflow-hidden text-sm open:flex open:flex-col"
        data-resource-child
        data-blocking={model.busy || model.dirty || undefined}
        aria-labelledby={title}
        closeOnBackdrop={false}
        ref={(dialog) => dialog?.showModal()}
        onCancel={(event) => {
          event.preventDefault();
          event.stopPropagation();
          close();
        }}
      >
        <header class="gh-dialog-head">
          <div class="min-w-0">
            <h2 id={title} class="gh-dialog-title flex items-center gap-2">
              <CodePullRequestCheck
                className="size-5 shrink-0 text-[var(--glass-accent)]"
                aria-hidden="true"
              />
              {t(model.title)}
            </h2>
            <p class="gh-hint mt-1 truncate" title={model.scope.fullPath}>
              {model.scope.fullPath}
            </p>
          </div>
          {(model.main || model.blocked) && (
            <button
              type="button"
              class="gh-btn gh-btn-icon gh-btn-quiet shrink-0"
              data-status-refresh
              title={t('statusServices.refresh')}
              aria-label={t('statusServices.refresh')}
              disabled={
                model.loading || model.busy || !!discard() || !model.online
              }
              onClick={refresh}
            >
              <ArrowRotateLeft aria-hidden="true" />
            </button>
          )}
        </header>
        <form
          ref={form}
          class="flex min-h-0 flex-col"
          onInput={check}
          onChange={check}
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            if (!discard()) void model.submit(event.currentTarget);
          }}
        >
          <div class="gh-dialog-body grid min-h-0 gap-3 overflow-y-auto overscroll-contain [overflow-wrap:anywhere] [&_bdi]:whitespace-pre-wrap">
            {model.loading && (
              <p class="gh-hint" role="status">
                {t('common.loading')}
              </p>
            )}
            {model.feedback && (
              <p role="status" class="font-medium text-[var(--glass-accent)]">
                {t('management.saved')}
              </p>
            )}
            {model.error && (
              <p role="alert" tabindex="-1" class="gh-error">
                {t(model.error)}
              </p>
            )}
            {!model.online && (
              <p role="status" class="gh-hint">
                {t('connection.offline')}
              </p>
            )}
            <Show when={model.report}>
              <fieldset
                class="grid min-w-0 gap-3.5"
                disabled={model.busy || model.blocked || !!discard()}
              >
                <Show when={model.main}>
                  <ServiceList />
                </Show>
                <Show when={model.draft && !model.review}>
                  <ServiceEditor />
                </Show>
                <Show when={model.review}>
                  <ServiceReview />
                </Show>
                <Show when={model.remove}>
                  {(item) => (
                    <>
                      <p>{t('statusServices.removeHint')}</p>
                      <code class="text-[13px]">{item().endpoint.origin}</code>
                      <label class="gh-field">
                        {t('management.confirm', { path: item().name })}
                        <input
                          class="gh-input"
                          required
                          name="confirm-status"
                          autocomplete="off"
                          autocapitalize="off"
                          value={model.confirmation}
                          onInput={(event) =>
                            model.setConfirmation(event.currentTarget.value)
                          }
                        />
                      </label>
                    </>
                  )}
                </Show>
              </fieldset>
            </Show>
          </div>
          <footer class="gh-dialog-foot">
            <Show
              when={!discard()}
              fallback={
                <>
                  <p role="alert" class="me-auto">
                    {t('management.discardTitle')}
                  </p>
                  <button type="button" class="gh-btn" onClick={close}>
                    {t('mrManage.keep')}
                  </button>
                  <button
                    type="button"
                    data-status-discard
                    class="gh-btn gh-btn-danger"
                    onClick={() => {
                      const action = discard();
                      setDiscard(undefined);
                      action?.();
                    }}
                  >
                    {t('management.discard')}
                  </button>
                </>
              }
            >
              <button
                type="button"
                data-status-back
                class="gh-btn"
                disabled={model.busy}
                onClick={close}
              >
                {t(
                  model.main
                    ? 'common.close'
                    : model.review
                      ? 'statusServices.back'
                      : 'common.cancel',
                )}
              </button>
              <Show when={model.report && model.main}>
                <button
                  type="button"
                  class="gh-btn gh-btn-primary"
                  data-status-add
                  disabled={!model.writable}
                  onClick={() => model.start()}
                >
                  {t('statusServices.add')}
                </button>
              </Show>
              <Show when={model.report && !model.main}>
                <button
                  type="submit"
                  class="gh-btn"
                  classList={{
                    'gh-btn-danger': !!model.remove,
                    'gh-btn-primary': !model.remove,
                  }}
                  disabled={!model.canSubmit}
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
