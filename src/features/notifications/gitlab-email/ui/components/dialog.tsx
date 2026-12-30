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
  ArrowUturnCcwLeft,
  Bell,
} from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { GitLabEmailVM } from '../../model/vm';
import { Preferences } from './preferences';

export const EmailDialog = withPropsViewModel(GitLabEmailVM, (props) => {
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
    else if (model.dirty) confirm(props.onClose);
    else props.onClose();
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
    const prompt = discard();
    queueMicrotask(() => {
      if (!form?.isConnected) return;
      const body = form.querySelector('.gh-dialog-body');
      if (body && !prompt) body.scrollTop = 0;
      const focus = prompt
        ? null
        : form.querySelector<HTMLElement>(
            '[role=alert][tabindex], [name=mail-level]:enabled',
          );
      (
        focus ?? form.querySelector<HTMLElement>('footer button:enabled')
      )?.focus({ preventScroll: true });
    });
  });
  return (
    <Portal>
      <GlassDialog
        className="gh-dialog gitlab-email w-[34rem] overflow-hidden text-sm open:flex open:flex-col"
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
              <Bell
                className="size-5 shrink-0 text-[var(--glass-accent)]"
                aria-hidden="true"
              />
              {t('gitlabEmail.title')}
            </h2>
            <p class="gh-hint mt-1 truncate" title={model.scope.fullPath}>
              {model.scope.fullPath}
            </p>
          </div>
          <button
            type="button"
            class="gh-btn gh-btn-icon gh-btn-quiet shrink-0"
            data-mail-refresh
            title={t('gitlabEmail.refresh')}
            aria-label={t('gitlabEmail.refresh')}
            disabled={
              model.loading || model.writing || !!discard() || !model.online
            }
            onClick={refresh}
          >
            <ArrowRotateLeft aria-hidden="true" />
          </button>
        </header>
        <form
          ref={form}
          class="flex min-h-0 flex-col"
          onInput={check}
          onChange={check}
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            if (!discard()) void model.save();
          }}
        >
          <div class="gh-dialog-body grid min-h-0 gap-3 overflow-y-auto overscroll-contain [overflow-wrap:anywhere]">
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
              <fieldset class="min-w-0" disabled={model.writing || !!discard()}>
                <Preferences />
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
                    data-mail-discard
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
              <Show when={model.hasEventEdits}>
                <button
                  type="button"
                  class="gh-btn gh-btn-quiet me-auto max-[440px]:px-2"
                  title={t('gitlabEmail.reset')}
                  aria-label={t('gitlabEmail.reset')}
                  disabled={model.writing}
                  data-mail-reset
                  onClick={model.resetEvents}
                >
                  <ArrowUturnCcwLeft aria-hidden="true" />
                  <span class="hidden min-[441px]:inline">
                    {t('gitlabEmail.reset')}
                  </span>
                </button>
              </Show>
              <button
                type="button"
                data-mail-close
                class="gh-btn"
                disabled={model.writing}
                onClick={close}
              >
                {t('common.close')}
              </button>
              <Show when={model.report}>
                <button
                  type="submit"
                  class="gh-btn gh-btn-primary"
                  disabled={!model.editable || !model.dirty}
                >
                  {t(
                    model.writing
                      ? 'common.saving'
                      : model.activating
                        ? 'gitlabEmail.activate'
                        : 'common.save',
                  )}
                </button>
              </Show>
            </Show>
          </footer>
        </form>
      </GlassDialog>
    </Portal>
  );
});
