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
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { protectFormHistory } from '@/shared/lib/navigation/model/form-history';
import { Check, Xmark } from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { actionLabels, ManageMergeRequestVM } from '../model/vm';
import { actionIcons } from './action-icons';
import { Conflicts } from './components/conflicts';
import { Dependencies } from './components/dependencies';
import { Fields } from './components/fields';
import { MergedCommit } from './components/merged-commit';
import './dialog.css';

const hints = {
  subscribe: 'mrManage.subscribeHint',
  unsubscribe: 'mrManage.unsubscribeHint',
  todo: 'mrManage.todoHint',
  todo_done: 'mrManage.todoDoneHint',
  pipelines: 'mrManage.pipelineHint',
  lock: 'mrManage.lockHint',
  unlock: 'mrManage.unlockHint',
  reopen: 'mrManage.reopenHint',
} as const;

export const ManageMergeRequest = withPropsViewModel(
  ManageMergeRequestVM,
  (props) => {
    const model = props.model;
    const { action, request, project } = model;
    const composer = action === 'create' || action === 'edit';
    const readOnly = () =>
      action === 'dependencies' && props.canEditDependencies === false;
    const Icon = actionIcons[action];
    const label = () => t(actionLabels[action]);
    const titleId = createUniqueId();
    const [canSave, setCanSave] = createSignal(
      !['dependencies', 'conflicts', 'delete'].includes(action),
    );
    const [time, setTime] = createSignal('time_estimate');
    const [discard, setDiscard] = createSignal(false);
    const danger = () =>
      action === 'delete' || (action === 'time' && time().startsWith('reset_'));
    let form!: HTMLFormElement;
    let initial = '';
    const snapshot = () => {
      const data = new FormData(form);
      // An untouched default can arrive after the dialog opened. Explicitly
      // clearing it still counts as an edit, including for browser navigation.
      if (composer && data.get('description') === model.description.initial)
        data.delete('description');
      if (action === 'create' && model.target.branch == null)
        data.delete('target');
      return JSON.stringify(Array.from(data));
    };
    const opener = document.activeElement;
    const returnTo =
      opener?.closest('details')?.querySelector('summary') ?? opener;
    onCleanup(() => {
      // Solid removes the dialog when the action ends, bypassing native close().
      queueMicrotask(() => {
        if (
          returnTo instanceof HTMLElement &&
          returnTo.isConnected &&
          document.activeElement === document.body
        )
          returnTo.focus({ preventScroll: true });
      });
    });
    const initializeFields = () => {
      initial = snapshot();
      let field: string | undefined;
      if (action === 'edit') field = 'title';
      if (action === 'create') {
        if (!props.initialSourceBranch) field = 'source';
        else field = new FormData(form).get('target') ? 'title' : 'target';
      }
      if (action === 'delete') field = 'confirm';
      if (action === 'time') field = 'duration';
      if (field && !window.matchMedia('(pointer: coarse)').matches)
        form
          .querySelector<HTMLInputElement>(`input[name="${field}"]`)
          ?.focus({ preventScroll: true });
    };
    const open = (element: HTMLDialogElement | null) => {
      if (!element) return;
      element.showModal();
      if (!model.resolvingTarget) initializeFields();
      else
        createEffect(
          on(
            () => model.resolvingTarget,
            (pending) => {
              if (!pending) initializeFields();
            },
          ),
        );
    };
    let lastField: HTMLElement | null = null;
    let leaveAfterDiscard: (() => void) | undefined;
    const dirty = () => {
      if (!form || model.result || model.resolvingTarget || !initial)
        return false;
      if (discard()) return true;
      if (composer) return initial !== snapshot() || model.hasMetadataChanges;
      if (action === 'conflicts') {
        return !!(
          model.conflictDraft?.changed || new FormData(form).get('message')
        );
      }
      if (action === 'dependencies')
        return !!new FormData(form).get('reference');
      return (
        (action === 'cherry_pick' ||
          action === 'revert' ||
          action === 'time') &&
        initial !== snapshot()
      );
    };
    const confirmDiscard = (leave?: () => void) => {
      if (discard()) return;
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.closest('fieldset'))
        lastField = active;
      leaveAfterDiscard = leave;
      setDiscard(true);
    };
    const checkDraft = protectFormHistory({
      history: model.globals.history,
      dirty,
      busy: () => model.busy,
      writing: () => model.writing,
      confirm: confirmDiscard,
      close: props.onClose,
    });
    const resume = () => {
      leaveAfterDiscard = undefined;
      setDiscard(false);
      checkDraft();
      queueMicrotask(() => {
        const field =
          lastField?.isConnected && !lastField.matches(':disabled')
            ? lastField
            : form.querySelector<HTMLElement>(
                'input[name="title"], textarea:enabled',
              );
        field?.focus({ preventScroll: true });
      });
    };
    const close = () => {
      if (model.writing) return;
      if (discard()) {
        resume();
        return;
      }
      if (dirty()) return confirmDiscard();
      props.onClose();
    };
    const submitLabel = () => {
      if (model.busy) return t('common.loading');
      if (action === 'create') return t('mrManage.submit');
      if (action === 'time' && danger()) return t('issues.resetTime');
      if (action === 'edit' || action === 'time' || action === 'dependencies')
        return t('common.save');
      return label();
    };
    return (
      <Portal>
        <GlassDialog
          ref={open}
          className={cn(
            'gh-dialog mr-management',
            (composer || action === 'conflicts') && 'mr-wide',
          )}
          aria-labelledby={titleId}
          closeOnBackdrop={false}
          onCancel={(event) => {
            event.preventDefault();
            close();
          }}
          onClose={props.onClose}
        >
          <form
            ref={form}
            onInput={checkDraft}
            onChange={checkDraft}
            onClick={checkDraft}
            onKeyUp={checkDraft}
            onSubmit={(event) => {
              event.preventDefault();
              if (canSave() && !discard() && !model.resolvingTarget)
                void model.submit(event.currentTarget);
            }}
            onKeyDown={(event) => {
              if (
                composer &&
                !event.isComposing &&
                !event.defaultPrevented &&
                event.key === 'Enter' &&
                (event.ctrlKey || event.metaKey)
              ) {
                event.preventDefault();
                form.requestSubmit();
              }
            }}
          >
            <header class="gh-dialog-head">
              <div class="min-w-0">
                <h2
                  class="gh-dialog-title flex items-center gap-2"
                  id={titleId}
                >
                  <Icon
                    className="size-5 shrink-0"
                    classList={{
                      'text-[var(--color-danger-fg)]': action === 'delete',
                      'text-[var(--glass-accent)]': action !== 'delete',
                    }}
                    aria-hidden="true"
                  />
                  {label()}
                </h2>
                <p
                  class="gh-hint mt-1 truncate"
                  title={project.path_with_namespace}
                >
                  {project.path_with_namespace}
                  {request && ` !${request.iid}`}
                </p>
              </div>
              <button
                type="button"
                class="gh-btn gh-btn-icon gh-btn-quiet"
                aria-label={t('common.close')}
                disabled={model.writing}
                onClick={close}
              >
                <Xmark />
              </button>
            </header>
            <div class="gh-dialog-body mr-scroll">
              <fieldset
                class="mr-content"
                disabled={model.busy || !!model.result || discard()}
              >
                {request && !composer && (
                  <p class="font-semibold text-sm">{request.title}</p>
                )}
                {action === 'conflicts' && <Conflicts onReady={setCanSave} />}
                {(action === 'cherry_pick' || action === 'revert') && (
                  <MergedCommit />
                )}
                {action === 'dependencies' && (
                  <Dependencies onReady={setCanSave} />
                )}
                {composer && (
                  <Show
                    when={!model.resolvingTarget}
                    fallback={
                      <p role="status" class="gh-hint">
                        {t('common.loading')}
                      </p>
                    }
                  >
                    <Fields onReady={setCanSave} onDraft={checkDraft} />
                  </Show>
                )}
                {request && action === 'delete' && (
                  <label class="gh-field">
                    {t('mrManage.confirm', { iid: request.iid })}
                    <input
                      class="gh-input"
                      name="confirm"
                      required
                      pattern={`!${request.iid}`}
                      autocomplete="off"
                      onInput={(event) =>
                        setCanSave(
                          event.currentTarget.value === `!${request.iid}`,
                        )
                      }
                    />
                  </label>
                )}
                {request && action === 'rebase' && (
                  <>
                    <p>
                      {t('mrManage.rebaseHint', {
                        source: request.source_branch,
                        target: request.target_branch,
                      })}
                    </p>
                    <label class="mr-check">
                      <input type="checkbox" name="skip" />
                      {t('mrManage.skip')}
                    </label>
                  </>
                )}
                {request && action === 'time' && (
                  <>
                    <dl class="mr-time">
                      <div>
                        <dt>{t('issues.estimate')}</dt>
                        <dd>
                          {request.time_stats?.human_time_estimate || '—'}
                        </dd>
                      </div>
                      <div>
                        <dt>{t('issues.spent')}</dt>
                        <dd>
                          {request.time_stats?.human_total_time_spent || '—'}
                        </dd>
                      </div>
                    </dl>
                    <label class="gh-field">
                      {t('issues.timeAction')}
                      <select
                        name="time"
                        class="gh-input"
                        onChange={(event) => setTime(event.currentTarget.value)}
                      >
                        <option value="time_estimate">
                          {t('issues.estimate')}
                        </option>
                        <option value="add_spent_time">
                          {t('issues.addSpent')}
                        </option>
                        <option value="reset_time_estimate">
                          {t('issues.resetTime')} · {t('issues.estimate')}
                        </option>
                        <option value="reset_spent_time">
                          {t('issues.resetTime')} · {t('issues.spent')}
                        </option>
                      </select>
                    </label>
                    {!danger() && (
                      <label class="gh-field">
                        {t('issues.duration')}
                        <input
                          class="gh-input"
                          name="duration"
                          required
                          placeholder="1h 30m"
                        />
                      </label>
                    )}
                  </>
                )}
                {request && action in hints && (
                  <p>
                    {t(hints[action as keyof typeof hints], {
                      source: request.source_branch,
                    })}
                  </p>
                )}
              </fieldset>
            </div>
            <Show when={model.result}>
              <p
                class="mr-feedback flex items-center gap-2 text-[var(--glass-accent)]"
                role="status"
              >
                {action !== 'rebase' && <Check />}
                {model.result}
              </p>
            </Show>
            <Show when={model.error}>
              <p class="gh-error mr-feedback" role="alert">
                {model.error}
              </p>
            </Show>
            <footer class="gh-dialog-foot">
              <Show
                when={!discard()}
                fallback={
                  <>
                    <span class="me-auto text-sm" role="alert">
                      {t('mrManage.discardHint')}
                    </span>
                    <button
                      type="button"
                      class="gh-btn"
                      ref={(el) => queueMicrotask(() => el.focus())}
                      onClick={resume}
                    >
                      {t('mrManage.keep')}
                    </button>
                    <button
                      type="button"
                      class="gh-btn gh-btn-danger"
                      onClick={() => (leaveAfterDiscard ?? props.onClose)()}
                    >
                      {t('mrManage.discard')}
                    </button>
                  </>
                }
              >
                <button
                  type="button"
                  class="gh-btn gh-btn-quiet"
                  disabled={model.writing}
                  onClick={close}
                >
                  {t(
                    model.result || readOnly()
                      ? 'common.close'
                      : 'common.cancel',
                  )}
                </button>
                {!model.result && !readOnly() && (
                  <button
                    type="submit"
                    class="gh-btn"
                    classList={{
                      'gh-btn-danger': danger(),
                      'gh-btn-primary': !danger(),
                    }}
                    disabled={
                      model.writing || model.resolvingTarget || !canSave()
                    }
                    aria-keyshortcuts={
                      composer ? 'Control+Enter Meta+Enter' : undefined
                    }
                  >
                    {submitLabel()}
                    {composer && (
                      <kbd
                        aria-hidden="true"
                        class="ms-1 hidden text-[11px] opacity-80 sm:inline"
                      >
                        {/Mac|iPad|iPhone/.test(navigator.platform)
                          ? '⌘ ↵'
                          : 'Ctrl ↵'}
                      </kbd>
                    )}
                  </button>
                )}
              </Show>
            </footer>
          </form>
        </GlassDialog>
      </Portal>
    );
  },
);
