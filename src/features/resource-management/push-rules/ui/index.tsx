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
import { ArrowRotateLeft, ShieldCheck } from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { PolicyPreview } from '../../ui/components/fields/policy-summary';
import { PushRulesVM } from '../model/vm';
import { Editor } from './components/editor';

export const PushRules = withPropsViewModel(PushRulesVM, (props) => {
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
    busy: () => model.writing,
    writing: () => model.writing,
    confirm,
    close: props.onClose,
  });
  const close = () => {
    if (model.writing) return;
    if (discard()) setDiscard(undefined);
    else if (model.editing && model.dirty) confirm(model.back);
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
    if (model.loading || model.writing) return;
    const prompt = discard() || model.review;
    const selector = prompt
      ? 'footer button:enabled'
      : model.removing
        ? '[name=confirm-push]'
        : `[data-push-tab=${model.tab}]`;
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
        : model.removing
          ? 'management.delete'
          : model.review
            ? 'common.save'
            : 'approvalDefaults.next',
    );
  return (
    <Portal>
      <GlassDialog
        className="gh-dialog push-rules w-[38rem] overflow-hidden text-sm open:flex open:flex-col"
        data-resource-child
        data-blocking={model.writing || model.dirty || undefined}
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
              <ShieldCheck
                className="size-5 shrink-0 text-[var(--glass-accent)]"
                aria-hidden="true"
              />
              {t(model.title)}
            </h2>
            <p class="gh-hint mt-1 truncate" title={model.scope.fullPath}>
              {model.scope.fullPath}
            </p>
          </div>
          {(model.editing || model.blocked) && (
            <button
              type="button"
              class="gh-btn gh-btn-icon gh-btn-quiet shrink-0"
              data-push-refresh
              title={t('pushRules.refresh')}
              aria-label={t('pushRules.refresh')}
              disabled={
                model.loading || model.writing || !!discard() || !model.online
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
            if (!discard()) void model.submit();
          }}
        >
          <div class="gh-dialog-body grid min-h-0 scroll-pt-16 gap-3 overflow-y-auto overscroll-contain pt-0 [overflow-wrap:anywhere] [&>*:first-child]:pt-3 [&_bdi]:whitespace-pre-wrap">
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
                disabled={model.writing || !!discard()}
              >
                <Show when={model.editing}>
                  <Editor />
                </Show>
                <Show when={model.summary}>
                  {(summary) => <PolicyPreview summary={summary()} />}
                </Show>
                <Show when={model.removing}>
                  <p>
                    {t(
                      model.group
                        ? 'pushRules.deleteGroup'
                        : 'pushRules.deleteProject',
                    )}
                  </p>
                  <label class="gh-field">
                    {t('management.confirm', { path: model.scope.fullPath })}
                    <input
                      class="gh-input"
                      required
                      name="confirm-push"
                      autocomplete="off"
                      autocapitalize="off"
                      value={model.confirmation}
                      onInput={(event) =>
                        model.confirm(event.currentTarget.value)
                      }
                    />
                  </label>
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
                    data-push-discard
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
                data-push-back
                class="gh-btn"
                disabled={model.writing}
                onClick={close}
              >
                {t(model.editing ? 'common.close' : 'common.cancel')}
              </button>
              <Show when={model.report && !model.report.rule?.unknown}>
                <button
                  type="submit"
                  class="gh-btn"
                  classList={{
                    'gh-btn-danger': model.removing,
                    'gh-btn-primary': !model.removing,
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
