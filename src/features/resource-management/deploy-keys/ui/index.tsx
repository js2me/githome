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
import { ArrowRotateLeft, Key, Plus } from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { DeployKeysVM } from '../model/vm';
import { KeyEditor } from './components/editor';
import { KeyList } from './components/list';
import { KeyReview } from './components/review';
import './keys.css';

export const DeployKeys = withPropsViewModel(DeployKeysVM, (props) => {
  const { model } = props;
  const title = createUniqueId();
  const opener = document.activeElement;
  const [discard, setDiscard] = createSignal<() => void>();
  let form!: HTMLFormElement;
  let previous: HTMLElement | undefined;
  let offset = 0;
  let row = 0;
  const confirm = (next: () => void) => {
    if (discard()) return;
    previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : undefined;
    setDiscard(() => next);
  };
  const check = protectFormHistory({
    history: model.globals.history,
    dirty: () => model.dirty,
    busy: () => model.writing,
    writing: () => model.writing,
    confirm,
    close: props.onClose,
  });
  const close = () => {
    if (model.writing) return;
    if (discard()) {
      setDiscard(undefined);
      queueMicrotask(() => {
        if (previous?.isConnected) previous.focus();
      });
    } else if (
      model.dirty &&
      (!model.review || model.blocked || !model.current)
    )
      confirm(model.back);
    else model.back();
  };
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
  const focusTarget = () => {
    if (model.review) {
      if (!model.needsPath) return '[data-key-back]';
      return window.matchMedia('(pointer: coarse)').matches
        ? '[data-key-summary]'
        : '[name=key-confirm]';
    }
    if (model.main) {
      if (model.resultId) return '[data-key-notice]';
      if (row) return `[data-deploy-id="${row}"] [data-key-edit]`;
      return window.matchMedia('(pointer: coarse)').matches
        ? '[data-key-add]'
        : '[data-keys-filter]';
    }
    if (model.pane === 'enable')
      return model.source ? '[data-key-result]' : '[name=key-source]';
    return '[name=key-name]';
  };
  createEffect(() => {
    if (model.busy || !form || discard()) return;
    const main = model.main;
    if (!main && model.selected) row = model.selected.id;
    const target = focusTarget();
    const position = main && !model.resultId ? offset : 0;
    if (main) row = 0;
    queueMicrotask(() => {
      if (!form.isConnected || discard()) return;
      const body = form.querySelector('.gh-dialog-body');
      // Clearing an inline error as the user types must not move the cursor.
      const selector = model.error ? '[role=alert][tabindex]' : target;
      if (body) body.scrollTop = model.error ? 0 : position;
      (
        form.querySelector<HTMLElement>(selector) ??
        form.querySelector<HTMLElement>('[data-key-back]')
      )?.focus({ preventScroll: true });
    });
  });
  const submitLabel = () =>
    t(
      model.writing
        ? 'common.saving'
        : model.review?.kind === 'remove'
          ? 'deployKeys.remove'
          : model.review?.kind === 'enable'
            ? 'deployKeys.attach'
            : model.review?.kind === 'add'
              ? 'deployKeys.add'
              : model.review
                ? 'common.save'
                : model.pane === 'enable'
                  ? 'deployKeys.lookup'
                  : 'approvalDefaults.next',
    );
  return (
    <Portal>
      <GlassDialog
        className="gh-dialog deploy-dialog"
        data-deploy-dialog
        data-resource-child
        data-blocking={model.writing || model.dirty || undefined}
        aria-labelledby={title}
        closeOnBackdrop={false}
        ref={(node) => {
          if (node && !node.open) node.showModal();
        }}
        onCancel={(event) => {
          event.preventDefault();
          event.stopPropagation();
          close();
        }}
      >
        <header class="gh-dialog-head">
          <div class="min-w-0">
            <h2
              class="gh-dialog-title flex items-center gap-2"
              aria-live="polite"
              id={title}
            >
              <Key
                className="size-5 shrink-0 text-[var(--glass-accent)]"
                aria-hidden="true"
              />
              {t(model.title)}
            </h2>
            <p class="gh-hint mt-1 truncate" title={model.scope.fullPath}>
              {model.scope.fullPath}
            </p>
          </div>
          <Show when={model.main}>
            <button
              type="button"
              class="gh-btn gh-btn-icon gh-btn-quiet"
              data-key-refresh
              aria-label={t('deployKeys.refresh')}
              title={t('deployKeys.refresh')}
              onClick={() => {
                offset = 0;
                void model.refresh();
              }}
              disabled={model.busy || !model.online}
            >
              <ArrowRotateLeft aria-hidden="true" />
            </button>
          </Show>
        </header>
        <form
          ref={form}
          onInput={check}
          onChange={check}
          autocomplete="off"
          onKeyDown={(event) => {
            if (event.key === 'Enter' && event.repeat) event.preventDefault();
          }}
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            if (!discard()) void model.submit();
          }}
        >
          <div
            class="gh-dialog-body"
            aria-busy={model.busy}
            onScroll={(event) => {
              if (model.main) offset = event.currentTarget.scrollTop;
            }}
          >
            <Show when={model.loading}>
              <p class="gh-hint" role="status">
                {t('common.loading')}
              </p>
            </Show>
            <Show when={!model.online}>
              <p role="alert" tabindex="-1" class="gh-error">
                {t(model.current ? 'connection.offline' : 'deployKeys.changed')}
              </p>
            </Show>
            <Show when={model.error} keyed>
              {(message) => (
                <p role="alert" tabindex="-1" data-key-error class="gh-error">
                  {t(message)}
                </p>
              )}
            </Show>
            <Show when={model.notice} keyed>
              {(message) => (
                <p
                  role="status"
                  tabindex="-1"
                  data-key-notice={message}
                  class={
                    message === 'deployKeys.partial'
                      ? 'gh-error'
                      : 'font-medium text-[var(--color-brand)]'
                  }
                >
                  {t(message)}
                </p>
              )}
            </Show>
            <Show when={model.report && model.current}>
              <Show when={!model.report?.branches}>
                <p class="gh-hint" role="status">
                  {t('deployKeys.unknown')}
                </p>
              </Show>
              <fieldset
                class="grid min-w-0 gap-3.5"
                disabled={model.busy || model.blocked || !!discard()}
              >
                <Show when={model.main}>
                  <div class="deploy-tools">
                    <button
                      type="button"
                      class="gh-btn gh-btn-primary"
                      data-key-add
                      onClick={() => model.start('add')}
                      disabled={!model.editable || !model.secure}
                    >
                      <Plus aria-hidden="true" />
                      {t('deployKeys.add')}
                    </button>
                    <button
                      type="button"
                      class="gh-btn"
                      data-key-enable
                      onClick={() => model.start('enable')}
                      disabled={!model.editable}
                    >
                      {t('deployKeys.enable')}
                    </button>
                  </div>
                  <Show when={!model.secure}>
                    <span class="gh-hint">{t('deployKeys.secure')}</span>
                  </Show>
                  <KeyList />
                </Show>
                <Show when={!model.main && !model.review}>
                  <KeyEditor />
                </Show>
                <Show when={model.review}>
                  <KeyReview />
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
                  <button
                    type="button"
                    class="gh-btn"
                    ref={(node) => queueMicrotask(() => node.focus())}
                    onClick={close}
                  >
                    {t('mrManage.keep')}
                  </button>
                  <button
                    type="button"
                    data-key-discard
                    class="gh-btn gh-btn-danger"
                    onClick={() => {
                      const next = discard();
                      setDiscard(undefined);
                      next?.();
                    }}
                  >
                    {t('management.discard')}
                  </button>
                </>
              }
            >
              <button
                type="button"
                class="gh-btn"
                data-key-back
                onClick={close}
                disabled={model.writing}
              >
                {t(
                  model.main ||
                    !model.current ||
                    (model.blocked && !model.online)
                    ? 'common.close'
                    : model.blocked
                      ? 'pipelines.refresh'
                      : model.review && model.review.kind !== 'remove'
                        ? 'statusServices.back'
                        : 'common.cancel',
                )}
              </button>
              <Show
                when={
                  !model.main &&
                  model.current &&
                  !model.blocked &&
                  (!model.source || model.review)
                }
              >
                <button
                  type="submit"
                  class="gh-btn"
                  data-key-submit
                  classList={{
                    'gh-btn-danger': model.review?.kind === 'remove',
                    'gh-btn-primary': model.review?.kind !== 'remove',
                  }}
                  disabled={!model.canSubmit}
                  onClick={(event) => {
                    if (event.detail > 1) event.preventDefault();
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
