import { withPropsViewModel } from 'mobx-view-model-solid';
import { createSignal, createUniqueId, Show } from 'solid-js';
import { Portal } from 'solid-js/web';
import { t } from '@/shared/lib/i18n';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { actionLabels, ManageMergeRequestVM } from '../model/vm';
import { Conflicts } from './components/conflicts';
import { Dependencies } from './components/dependencies';
import { Fields } from './components/fields';
import { MergedCommit } from './components/merged-commit';
import './dialog.css';

export const ManageMergeRequest = withPropsViewModel(
  ManageMergeRequestVM,
  (props) => {
    const model = props.model;
    const { action, request, project } = model;
    const label = () => t(actionLabels[action]);
    const titleId = createUniqueId();
    const [canSave, setCanSave] = createSignal(
      action !== 'dependencies' && action !== 'conflicts',
    );
    const [time, setTime] = createSignal('time_estimate');
    const open = (element: HTMLDialogElement | null) => element?.showModal();
    const danger = () =>
      action === 'delete' || (action === 'time' && time().startsWith('reset_'));
    return (
      <Portal>
        <GlassDialog
          ref={open}
          className="mr-management"
          aria-labelledby={titleId}
          closeOnBackdrop={false}
          onCancel={(event) => {
            if (model.busy) event.preventDefault();
          }}
          onClose={props.onClose}
        >
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void model.submit(event.currentTarget);
            }}
          >
            <header class="border-[var(--glass-border)] border-b p-4">
              <h2 id={titleId} class="font-semibold text-base">
                {label()}
              </h2>
              <p class="mt-1 break-all text-fg-muted text-xs">
                {project.path_with_namespace}
                {request && ` !${request.iid} · ${request.title}`}
              </p>
            </header>
            <fieldset
              class="grid min-w-0 gap-3 overflow-y-auto p-4"
              disabled={model.busy || !!model.result}
            >
              {action === 'conflicts' && <Conflicts onReady={setCanSave} />}
              {(action === 'cherry_pick' || action === 'revert') && (
                <MergedCommit />
              )}
              {action === 'dependencies' && (
                <Dependencies onReady={setCanSave} />
              )}
              {(action === 'create' || action === 'edit') && <Fields />}
              {request && action === 'delete' && (
                <label>
                  {t('mrManage.confirm', { iid: request.iid })}
                  <input
                    name="confirm"
                    required
                    pattern={`!${request.iid}`}
                    autocomplete="off"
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
                  <label>
                    <input type="checkbox" name="skip" />
                    {t('mrManage.skip')}
                  </label>
                </>
              )}
              {request && action === 'time' && (
                <>
                  <p>
                    {t('issues.estimate')} ·{' '}
                    {request.time_stats?.human_time_estimate || '—'} /{' '}
                    {t('issues.spent')} ·{' '}
                    {request.time_stats?.human_total_time_spent || '—'}
                  </p>
                  <label>
                    {t('issues.timeAction')}
                    <select
                      name="time"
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
                    <label>
                      {t('issues.duration')}
                      <input name="duration" required placeholder="1h 30m" />
                    </label>
                  )}
                </>
              )}
              {request &&
                ![
                  'delete',
                  'edit',
                  'rebase',
                  'time',
                  'dependencies',
                  'conflicts',
                  'revert',
                  'cherry_pick',
                ].includes(action) && (
                  <code class="break-all">
                    {request.source_branch} → {request.target_branch}
                  </code>
                )}
              <Show when={model.result}>
                <StatusMessage>{model.result}</StatusMessage>
              </Show>
            </fieldset>
            <Show when={model.error}>
              <div role="alert" class="max-h-32 overflow-auto px-4">
                <StatusMessage error>{model.error}</StatusMessage>
              </div>
            </Show>
            <footer class="flex flex-wrap justify-end gap-2 border-[var(--glass-border)] border-t p-4">
              <button
                type="button"
                class="glass-control rounded-lg px-3 py-2"
                disabled={model.busy}
                onClick={props.onClose}
              >
                {t(model.result ? 'common.close' : 'common.cancel')}
              </button>
              {!model.result && canSave() && (
                <button
                  type="submit"
                  class="glass-control rounded-lg px-3 py-2 font-semibold"
                  classList={{
                    'text-[var(--color-danger-fg)]': danger(),
                    'text-[var(--glass-accent)]': !danger(),
                  }}
                  disabled={model.busy}
                >
                  {model.busy
                    ? t('common.loading')
                    : action === 'edit' ||
                        action === 'time' ||
                        action === 'dependencies'
                      ? t('common.save')
                      : label()}
                </button>
              )}
            </footer>
          </form>
        </GlassDialog>
      </Portal>
    );
  },
);
