import { withPropsViewModel } from 'mobx-view-model-solid';
import { createSignal, createUniqueId, onCleanup, Show } from 'solid-js';
import { Portal } from 'solid-js/web';
import { t } from '@/shared/lib/i18n';
import { protectFormHistory } from '@/shared/lib/navigation/model/form-history';
import { ArrowRotateLeft, ShieldCheck } from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { ApprovalRulesVM } from '../model/vm';
import { RuleEditor } from './components/editor';
import { Overview } from './components/overview';
import './rules.css';

export const ApprovalRules = withPropsViewModel(ApprovalRulesVM, (props) => {
  const { model } = props;
  const title = createUniqueId();
  const [discard, setDiscard] = createSignal(false);
  const summary = () => model.pane === 'summary';
  const opener = document.activeElement;
  const returnTo =
    opener?.closest('details')?.querySelector('summary') ?? opener;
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
    if (discard()) {
      setDiscard(false);
      return;
    }
    if (model.dirty) {
      confirm();
      return;
    }
    model.back();
  };
  return (
    <Portal>
      <GlassDialog
        className="gh-dialog approval-dialog open:flex open:flex-col"
        ref={(node) => {
          if (node && !node.open) node.showModal();
        }}
        aria-labelledby={title}
        closeOnBackdrop={false}
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
      >
        <header class="gh-dialog-head">
          <div class="min-w-0">
            <h2 class="gh-dialog-title flex items-center gap-2" id={title}>
              <ShieldCheck
                className="size-5 shrink-0 text-[var(--glass-accent)]"
                aria-hidden="true"
              />
              {t(model.title)}
            </h2>
            <p class="gh-hint mt-1 truncate" title={model.scope.projectPath}>
              {model.scope.projectPath} !{model.scope.iid}
            </p>
          </div>
          {summary() && (
            <button
              class="gh-btn gh-btn-icon gh-btn-quiet"
              type="button"
              onClick={model.load}
              disabled={model.loading || !model.online}
              aria-label={t('approvalRules.refresh')}
              title={t('approvalRules.refresh')}
              data-rules-refresh
            >
              <ArrowRotateLeft aria-hidden="true" />
            </button>
          )}
        </header>
        <form
          class="flex min-h-0 flex-col"
          onChange={check}
          onClick={check}
          onInput={check}
          onSubmit={(event) => {
            event.preventDefault();
            if (!discard()) void model.submit();
          }}
        >
          <div class="gh-dialog-body grid min-h-0 gap-3 overflow-y-auto overscroll-contain">
            <Show
              when={summary()}
              fallback={
                <fieldset class="min-w-0" disabled={discard()}>
                  <RuleEditor />
                </fieldset>
              }
            >
              <Overview />
            </Show>
            {model.loading && (
              <p role="status" class="gh-hint">
                {t('common.loading')}
              </p>
            )}
          </div>
          {model.error && (
            <p class="gh-error approval-message" role="alert">
              {t(model.error)}
            </p>
          )}
          {!model.online && (
            <p class="gh-hint approval-message" role="status">
              {t('connection.offline')}
            </p>
          )}
          <footer class="gh-dialog-foot">
            <Show
              when={!discard()}
              fallback={
                <>
                  <p class="me-auto" role="alert">
                    {t('mrManage.discardHint')}
                  </p>
                  <button
                    type="button"
                    class="gh-btn"
                    onClick={() => setDiscard(false)}
                  >
                    {t('mrManage.keep')}
                  </button>
                  <button
                    type="button"
                    class="gh-btn gh-btn-danger"
                    data-rule-discard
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
                disabled={model.writing}
                onClick={close}
                data-rules-close
              >
                {t(
                  summary()
                    ? 'common.close'
                    : model.blocked
                      ? 'approvalRules.refresh'
                      : 'common.cancel',
                )}
              </button>
              {!summary() && !model.blocked && (
                <button
                  type="submit"
                  class="gh-btn"
                  classList={{
                    'gh-btn-danger': model.pane === 'delete',
                    'gh-btn-primary': model.pane !== 'delete',
                  }}
                  disabled={!model.canSubmit}
                >
                  {t(
                    model.writing
                      ? 'common.loading'
                      : model.pane === 'delete'
                        ? 'approvalRules.remove'
                        : 'common.save',
                  )}
                </button>
              )}
            </Show>
          </footer>
        </form>
      </GlassDialog>
    </Portal>
  );
});
