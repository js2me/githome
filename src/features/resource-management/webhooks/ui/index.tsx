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
  PlugConnection,
  Plus,
} from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { WebhooksVM } from '../model/vm';
import { HookConfirmation } from './components/confirmation';
import { HookEditor } from './components/editor/editor';
import { HookHistory } from './components/history';
import { HookList } from './components/list';
import './webhooks.css';

export const Webhooks = withPropsViewModel(WebhooksVM, (props) => {
  const model = props.model;
  const title = createUniqueId();
  const opener = document.activeElement;
  let form!: HTMLFormElement;
  const [discard, setDiscard] = createSignal<() => void>();
  const confirm = (action: () => void) => {
    if (!discard()) setDiscard(() => action);
  };
  const check = protectFormHistory({
    history: model.globals.history,
    dirty: () => model.dirty,
    busy: () => model.busy,
    writing: () => model.writing,
    confirm,
    close: props.onClose,
  });
  const back = () => {
    if (model.loading && !model.writing && !model.dirty) return props.onClose();
    if (model.busy) return;
    if (discard()) setDiscard(undefined);
    else if (model.dirty && !model.review) confirm(model.back);
    else model.back();
  };
  const refresh = () => {
    if (model.dirty) confirm(model.reload);
    else if (model.pane === 'history' && !model.blocked)
      void model.history(1, model.status);
    else void model.reload();
  };
  const list = () => model.pane === 'list';
  const history = () => model.pane === 'history';
  const danger = () => model.pane === 'delete' || model.pane === 'removeKey';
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
    if (model.busy) return;
    const prompt = discard() || !!model.review;
    const target = prompt
      ? 'footer button:enabled'
      : model.error
        ? '[role=alert]'
        : list()
          ? '[data-hooks-search]'
          : history()
            ? '[data-hook-status]'
            : danger()
              ? '[name=hook-confirm]'
              : model.draft
                ? `[data-hook-tab=${model.draft.tab}]`
                : '[data-hook-event]';
    queueMicrotask(() => {
      if (!form?.isConnected) return;
      const body = form.querySelector('.gh-dialog-body');
      if (body) body.scrollTop = 0;
      const button =
        form.querySelector<HTMLElement>(target) ??
        form.querySelector<HTMLElement>('footer button:enabled');
      button?.focus({ preventScroll: true });
    });
  });
  return (
    <Portal>
      <GlassDialog
        className="gh-dialog hooks-dialog w-[42rem] overflow-hidden text-sm open:flex open:flex-col"
        data-resource-child
        data-blocking={model.dirty || model.writing || undefined}
        aria-labelledby={title}
        ref={(element) => element?.showModal()}
        closeOnBackdrop={false}
        onCancel={(event) => {
          event.preventDefault();
          event.stopPropagation();
          back();
        }}
      >
        <header class="gh-dialog-head">
          <div class="min-w-0">
            <h2 class="gh-dialog-title flex items-center gap-2" id={title}>
              <PlugConnection
                className="size-5 shrink-0 text-[var(--glass-accent)]"
                aria-hidden="true"
              />
              {t(model.title)}
            </h2>
            <p class="gh-hint mt-1 truncate" title={model.scope.fullPath}>
              {model.scope.fullPath}
              {model.hook && ` · #${model.hook.id}`}
            </p>
          </div>
          <Show when={list() || history() || model.blocked}>
            <button
              type="button"
              data-hook-refresh
              class="gh-btn gh-btn-icon gh-btn-quiet"
              title={t('issues.refresh')}
              aria-label={t('issues.refresh')}
              disabled={!model.online || model.busy || !!discard()}
              onClick={refresh}
            >
              <ArrowRotateLeft aria-hidden="true" />
            </button>
          </Show>
        </header>
        <form
          ref={form}
          noValidate
          autocomplete="off"
          class="flex min-h-0 flex-col"
          onInput={check}
          onChange={check}
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            if (!discard()) void model.submit(form);
          }}
        >
          <div class="gh-dialog-body hooks-stack min-h-0 overflow-y-auto overscroll-contain">
            <Show when={model.loading}>
              <p role="status" class="gh-hint">
                {t('common.loading')}
              </p>
            </Show>
            <Show when={!model.online}>
              <p role="status" class="gh-hint">
                {t('connection.offline')}
              </p>
            </Show>
            <Show when={model.notice}>
              <p
                role="status"
                class="font-medium text-[var(--glass-accent)]"
                data-hook-result
              >
                {model.notice}
              </p>
            </Show>
            <Show when={model.error}>
              {(reason) => (
                <p
                  role="alert"
                  tabindex="-1"
                  class="gh-error"
                  data-hook-error={reason()}
                >
                  {t(`hooks.${reason()}`)}
                </p>
              )}
            </Show>
            <Show when={model.report}>
              <fieldset
                disabled={model.busy || !!discard() || model.blocked}
                class="hooks-stack"
              >
                <Show when={list()}>
                  <HookList />
                </Show>
                <Show when={history()}>
                  <HookHistory />
                </Show>
                <Show when={!!model.draft && !model.review && !danger()}>
                  <HookEditor />
                </Show>
                <Show
                  when={
                    model.review ||
                    danger() ||
                    model.pane === 'test' ||
                    model.pane === 'resend'
                  }
                >
                  <HookConfirmation />
                </Show>
              </fieldset>
            </Show>
          </div>
          <footer class="gh-dialog-foot">
            <Show
              when={!discard()}
              fallback={
                <>
                  <p class="me-auto text-[13px]" role="alert">
                    {t('management.discardTitle')}
                  </p>
                  <button class="gh-btn" type="button" onClick={back}>
                    {t('mrManage.keep')}
                  </button>
                  <button
                    class="gh-btn gh-btn-danger"
                    type="button"
                    data-hook-discard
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
                data-hook-back
                class="gh-btn"
                disabled={
                  model.writing ||
                  model.preparing ||
                  (model.loading && model.dirty)
                }
                onClick={back}
              >
                {t(
                  list() || model.loading
                    ? 'common.close'
                    : model.review || history()
                      ? 'resourceLabels.back'
                      : 'common.cancel',
                )}
              </button>
              <Show when={list() && model.report && !model.blocked}>
                <button
                  type="button"
                  class="gh-btn gh-btn-primary"
                  data-hook-add
                  disabled={!model.ready}
                  onClick={model.create}
                >
                  <Plus aria-hidden="true" />
                  {t('hooks.create')}
                </button>
              </Show>
              <Show when={!list() && !history()}>
                <button
                  type="submit"
                  class="gh-btn"
                  data-hook-submit
                  classList={{
                    'gh-btn-danger': danger(),
                    'gh-btn-primary': !danger(),
                  }}
                  disabled={!model.canSubmit}
                >
                  {t(model.submitLabel)}
                </button>
              </Show>
            </Show>
          </footer>
        </form>
      </GlassDialog>
    </Portal>
  );
});
