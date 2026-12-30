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
import { ArrowRotateLeft, BranchesDown } from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { TargetRulesVM } from '../model/vm';
import { TargetRuleEditor } from './components/editor';
import { TargetRuleList } from './components/list';

export const TargetBranchRules = withPropsViewModel(TargetRulesVM, (props) => {
  const { model } = props;
  let form!: HTMLFormElement;
  const heading = createUniqueId();
  const opener = document.activeElement;
  const [discard, setDiscard] = createSignal(false);
  let leave: (() => void) | undefined;
  const confirm = (next?: () => void) => {
    if (discard()) return;
    leave = next;
    setDiscard(true);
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
    if (discard()) setDiscard(false);
    else if (model.dirty) confirm();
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
  createEffect(() => {
    const adding = model.adding;
    if (model.loading || model.writing) return;
    const selector =
      adding && !discard() ? 'input[name=pattern]' : 'footer button:enabled';
    queueMicrotask(() => {
      if (form?.isConnected)
        form
          .querySelector<HTMLElement>(selector)
          ?.focus({ preventScroll: true });
    });
  });
  return (
    <Portal>
      <GlassDialog
        className="gh-dialog target-rules w-[38rem] overflow-hidden text-sm open:flex open:flex-col"
        data-resource-child
        data-blocking={model.writing || model.dirty || undefined}
        aria-labelledby={heading}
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
            <h2 id={heading} class="gh-dialog-title flex items-center gap-2">
              <BranchesDown
                className="size-5 shrink-0 text-[var(--glass-accent)]"
                aria-hidden="true"
              />
              {t(
                model.adding
                  ? 'targetRules.new'
                  : model.selected
                    ? 'targetRules.delete'
                    : 'targetRules.title',
              )}
            </h2>
            <p class="gh-hint mt-1 truncate" title={model.scope.projectPath}>
              {model.scope.projectPath}
            </p>
          </div>
          {(!model.editing || model.blocked) && (
            <button
              type="button"
              class="gh-btn gh-btn-icon gh-btn-quiet shrink-0"
              disabled={!model.online || model.loading || model.writing}
              title={t('targetRules.refresh')}
              aria-label={t('targetRules.refresh')}
              data-target-refresh
              onClick={model.refresh}
            >
              <ArrowRotateLeft aria-hidden="true" />
            </button>
          )}
        </header>
        <form
          class="flex min-h-0 flex-col"
          ref={form}
          onInput={check}
          onChange={check}
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            if (!discard()) void model.submit();
          }}
        >
          <div class="gh-dialog-body grid min-h-0 gap-3 overflow-y-auto overscroll-contain [overflow-wrap:anywhere]">
            {model.loading && (
              <p role="status" class="gh-hint">
                {t('common.loading')}
              </p>
            )}
            {model.feedback && (
              <p role="status" class="font-medium text-[var(--glass-accent)]">
                {t(model.feedback)}
              </p>
            )}
            {model.report && !model.editing && <TargetRuleList />}
            {model.adding && (
              <fieldset class="min-w-0" disabled={discard()}>
                <TargetRuleEditor />
              </fieldset>
            )}
            <Show when={model.selected}>
              {(item) => (
                <p>
                  {t('targetRules.deleteHint', {
                    name: item().name,
                    branch: item().targetBranch,
                  })}
                </p>
              )}
            </Show>
            {model.error && (
              <p class="gh-error" role="alert">
                {t(model.error)}
              </p>
            )}
            {!model.online && (
              <p role="status" class="gh-hint">
                {t('connection.offline')}
              </p>
            )}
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
                    class="gh-btn gh-btn-danger"
                    data-target-discard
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
                data-target-close
                disabled={model.writing}
                onClick={close}
              >
                {t(model.editing ? 'common.cancel' : 'common.close')}
              </button>
              <Show
                when={model.editing}
                fallback={
                  model.report?.editable && (
                    <button
                      type="button"
                      class="gh-btn gh-btn-primary"
                      data-target-add
                      disabled={!model.canManage}
                      onClick={() => model.edit()}
                    >
                      {t('targetRules.add')}
                    </button>
                  )
                }
              >
                <button
                  type="submit"
                  disabled={!model.canSubmit}
                  class="gh-btn"
                  classList={{
                    'gh-btn-danger': !!model.selected,
                    'gh-btn-primary': !model.selected,
                  }}
                >
                  {t(
                    model.writing
                      ? 'common.saving'
                      : model.selected
                        ? 'targetRules.delete'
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
