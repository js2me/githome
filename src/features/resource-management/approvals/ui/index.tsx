import { withPropsViewModel } from 'mobx-view-model-solid';
import {
  createEffect,
  createSignal,
  createUniqueId,
  For,
  onCleanup,
  Show,
} from 'solid-js';
import { Portal } from 'solid-js/web';
import { t } from '@/shared/lib/i18n';
import { protectFormHistory } from '@/shared/lib/navigation/model/form-history';
import { ArrowRotateLeft, ShieldCheck } from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { PolicyPreview } from '../../ui/components/fields/policy-summary';
import { ApprovalSettingsVM } from '../model/vm';
import { Policy } from './components/policy';
import { RuleEditor } from './components/rules/editor';
import { Rules } from './components/rules/list';

export const ApprovalSettings = withPropsViewModel(
  ApprovalSettingsVM,
  (props) => {
    const model = props.model;
    const title = createUniqueId();
    const opener = document.activeElement;
    let form!: HTMLFormElement;
    const [discard, setDiscard] = createSignal(false);
    let leave: (() => void) | undefined;
    const confirm = (next: () => void) => {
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
        leave = undefined;
        setDiscard(false);
      } else if (
        !model.review &&
        (model.editing ? model.draft?.dirty : model.dirty)
      )
        confirm(model.back);
      else model.back();
    };
    const refresh = () =>
      model.dirty ? confirm(model.refresh) : void model.refresh();
    const main = () => !model.editing && !model.review;
    const submitLabel = () =>
      t(
        model.writing
          ? 'common.saving'
          : model.remove
            ? 'approvalRules.remove'
            : model.review
              ? 'common.save'
              : 'approvalDefaults.next',
      );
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
        : model.draft
          ? '[name=rule-name]'
          : model.remove
            ? '[name=confirm-rule]'
            : '[aria-pressed=true][data-approval-tab]';
      const error = model.error;
      queueMicrotask(() => {
        if (!form?.isConnected) return;
        const body = form.querySelector('.gh-dialog-body');
        if (body) body.scrollTop = 0;
        const focus = form.querySelector<HTMLElement>(
          error && !prompt ? '[role=alert]' : selector,
        );
        (
          focus ?? form.querySelector<HTMLElement>('footer button:enabled')
        )?.focus({ preventScroll: true });
      });
    });
    return (
      <Portal>
        <GlassDialog
          className="gh-dialog approval-settings w-[42rem] overflow-hidden text-sm open:flex open:flex-col"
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
            {(main() || model.blocked) && (
              <button
                type="button"
                class="gh-btn gh-btn-icon gh-btn-quiet shrink-0"
                data-approval-refresh
                title={t('approvalDefaults.refresh')}
                aria-label={t('approvalDefaults.refresh')}
                disabled={
                  model.loading || model.writing || discard() || !model.online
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
            <div class="gh-dialog-body grid min-h-0 gap-3 overflow-y-auto overscroll-contain [overflow-wrap:anywhere]">
              {model.loading && (
                <p class="gh-hint" role="status">
                  {t('common.loading')}
                </p>
              )}
              {model.feedback && (
                <p role="status" class="font-medium text-[var(--glass-accent)]">
                  {t(
                    model.settingsDirty
                      ? 'approvalDefaults.pendingSettings'
                      : 'management.saved',
                  )}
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
                {(current) => (
                  <fieldset
                    class="grid min-w-0 gap-4"
                    disabled={model.writing || discard()}
                  >
                    <Show when={main()}>
                      <div
                        class="flex min-w-0 flex-wrap gap-1 rounded-lg bg-canvas-muted p-1"
                        role="group"
                        aria-label={t('approvalDefaults.title')}
                      >
                        <For each={['settings', 'rules'] as const}>
                          {(tab) => (
                            <button
                              type="button"
                              class="gh-btn grow"
                              data-approval-tab={tab}
                              classList={{ 'gh-btn-quiet': tab !== model.tab }}
                              aria-pressed={tab === model.tab}
                              onClick={() => model.switchTab(tab)}
                            >
                              {t(`approvalDefaults.${tab}`)}
                              {tab === 'settings' && model.settingsDirty && (
                                <span
                                  class="size-1.5 shrink-0 rounded-full bg-[var(--glass-accent)]"
                                  aria-label={t('approvalDefaults.unsaved')}
                                />
                              )}
                              {tab === 'rules' && current().rules && (
                                <span class="gh-hint tabular-nums">
                                  {current().rules!.length}
                                </span>
                              )}
                            </button>
                          )}
                        </For>
                      </div>
                      {!current().access.editable && (
                        <p class="gh-hint">{t('approvalDefaults.readOnly')}</p>
                      )}
                      <Show
                        when={model.tab === 'settings'}
                        fallback={<Rules />}
                      >
                        <Policy />
                      </Show>
                    </Show>
                    <Show when={model.summary}>
                      {(summary) => <PolicyPreview summary={summary()} />}
                    </Show>
                    <Show when={!model.review && model.draft}>
                      <RuleEditor />
                    </Show>
                    <Show when={model.remove}>
                      {(item) => (
                        <>
                          <p>{t('approvalDefaults.deleteHint')}</p>
                          <label class="gh-field">
                            {t('approvalDefaults.deleteConfirm', {
                              name: item().name,
                            })}
                            <input
                              class="gh-input"
                              required
                              name="confirm-rule"
                              autocomplete="off"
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
                )}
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
                      data-approval-discard
                      class="gh-btn gh-btn-danger"
                      onClick={() => {
                        const action = leave;
                        setDiscard(false);
                        leave = undefined;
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
                  data-approval-back
                  class="gh-btn"
                  disabled={model.writing}
                  onClick={close}
                >
                  {t(main() ? 'common.close' : 'common.cancel')}
                </button>
                <Show when={model.report?.access.editable}>
                  <Show
                    when={main() && model.tab === 'rules'}
                    fallback={
                      <button
                        type="submit"
                        class="gh-btn"
                        disabled={!model.canSubmit}
                        classList={{
                          'gh-btn-danger': !!model.remove,
                          'gh-btn-primary': !model.remove,
                        }}
                      >
                        {submitLabel()}
                      </button>
                    }
                  >
                    {model.ruleAccess && (
                      <button
                        type="button"
                        data-approval-add
                        class="gh-btn gh-btn-primary"
                        disabled={!model.writable}
                        onClick={() => model.start()}
                      >
                        {t('approvalRules.new')}
                      </button>
                    )}
                  </Show>
                </Show>
              </Show>
            </footer>
          </form>
        </GlassDialog>
      </Portal>
    );
  },
);
