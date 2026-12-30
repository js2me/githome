import { useViewModel } from 'mobx-view-model-solid';
import { createUniqueId, For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import {
  CircleCheck,
  TriangleExclamation,
  Xmark,
} from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { ProjectResourcePageVM } from '../../../model/vm';

export function CommitActionDialog() {
  const model = useViewModel(ProjectResourcePageVM);
  const actions = model.commitActions;
  const title = createUniqueId();
  const suggestions = createUniqueId();
  let caller: HTMLElement | null = null;
  return (
    <Show when={actions.action} keyed>
      {(action) => (
        <GlassDialog
          ref={(node) => {
            if (!node) {
              const previous = caller;
              caller = null;
              queueMicrotask(() => {
                if (!actions.action && previous?.isConnected)
                  previous.focus({ preventScroll: true });
              });
              return;
            }
            if (node.open) return;
            caller =
              document.activeElement instanceof HTMLElement
                ? document.activeElement
                : null;
            node.showModal();
            if (!window.matchMedia('(pointer: coarse)').matches)
              node.querySelector('input')?.focus();
          }}
          className="gh-dialog commit-action-dialog"
          aria-labelledby={title}
          closeOnBackdrop={!actions.writing}
          onCancel={(event) => {
            event.preventDefault();
            actions.close();
          }}
          onClose={(event) => {
            const node = event.currentTarget;
            if (!node.isConnected) return;
            if (actions.writing) node.showModal();
            else actions.close();
          }}
        >
          <header class="gh-dialog-head">
            <h2 class="gh-dialog-title flex-1" id={title}>
              {t(`commits.${action}`)}
            </h2>
            <button
              type="button"
              class="gh-btn gh-btn-icon gh-btn-quiet"
              aria-label={t('common.close')}
              disabled={actions.writing}
              onClick={actions.close}
            >
              <Xmark aria-hidden="true" />
            </button>
          </header>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!actions.plan) void actions.submit();
            }}
          >
            <div class="gh-dialog-body grid gap-4">
              <div class="grid gap-1">
                <p class="gh-hint wrap-anywhere">
                  {model.project?.path_with_namespace}
                </p>
                <p class="wrap-anywhere font-semibold">
                  <code class="me-2 font-normal text-fg-muted">
                    {model.commit?.short_id}
                  </code>
                  {model.commit?.title}
                </p>
                <p class="gh-hint">{t(`commits.${action}Hint`)}</p>
              </div>
              <Show when={!actions.plan}>
                <fieldset disabled={actions.busy} class="grid min-w-0 gap-3">
                  <label class="gh-field">
                    {action === 'branch'
                      ? t('files.branch')
                      : t('analytics.targetBranch')}
                    <input
                      name="branch"
                      required
                      class="gh-input font-mono"
                      value={actions.branch}
                      list={action === 'branch' ? undefined : suggestions}
                      aria-invalid={actions.invalidBranch || undefined}
                      placeholder={
                        action === 'branch'
                          ? 'feature/…'
                          : t('mrManage.pickBranch')
                      }
                      spellcheck={false}
                      autocomplete="off"
                      onInput={(event) =>
                        actions.setBranch(event.currentTarget.value)
                      }
                    />
                    <Show when={action !== 'branch'}>
                      <datalist id={suggestions}>
                        <For
                          each={actions.branches.data?.filter(
                            (entry) => entry.can_push !== false,
                          )}
                        >
                          {(branch) => <option value={branch.name} />}
                        </For>
                      </datalist>
                    </Show>
                  </label>
                  <Show when={actions.invalidBranch}>
                    <p class="gh-error" role="alert">
                      {t('commits.badBranch')}
                    </p>
                  </Show>
                  <Show when={action !== 'branch' && actions.branches.error}>
                    <p class="gh-hint">{t('mrFilters.manual')}</p>
                  </Show>
                  <Show
                    when={
                      action !== 'branch' &&
                      actions.selected?.can_push === false
                    }
                  >
                    <p role="alert" class="gh-error">
                      {t('commits.noPermission')}
                    </p>
                  </Show>
                  <Show when={action === 'cherry_pick'}>
                    <label class="gh-field">
                      {t('commits.customMessage')}
                      <textarea
                        class="gh-input"
                        name="message"
                        rows={3}
                        value={actions.message}
                        placeholder={model.commit?.title}
                        onInput={(event) =>
                          actions.setMessage(event.currentTarget.value)
                        }
                      />
                    </label>
                  </Show>
                </fieldset>
              </Show>
              <Show when={actions.plan} keyed>
                {(plan) => (
                  <div
                    class="grid min-w-0 gap-3"
                    data-plan={plan.dryRun ? 'checked' : 'manual'}
                  >
                    <div class="commit-plan">
                      <span class="gh-hint">{t('analytics.targetBranch')}</span>
                      <strong class="wrap-anywhere font-mono">
                        {plan.intent.branch}
                      </strong>
                      <span class="gh-hint">{t('commits.head')}</span>
                      <code title={plan.head}>{plan.head.slice(0, 8)}</code>
                      {(plan.protected || plan.default) && (
                        <span class="col-span-full text-fg-muted text-xs">
                          {[
                            plan.protected && t('files.protected'),
                            plan.default && t('files.default'),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      )}
                    </div>
                    {plan.intent.message?.trim() && (
                      <p class="wrap-anywhere whitespace-pre-wrap font-mono text-sm">
                        {plan.intent.message}
                      </p>
                    )}
                    <p
                      class={plan.dryRun ? 'commit-saved' : 'commit-warning'}
                      role="status"
                    >
                      {plan.dryRun ? (
                        <CircleCheck aria-hidden="true" />
                      ) : (
                        <TriangleExclamation aria-hidden="true" />
                      )}
                      {t(plan.dryRun ? 'commits.ready' : 'commits.noPreview')}
                    </p>
                  </div>
                )}
              </Show>
              <Show when={!actions.online || actions.error}>
                <p class="gh-error wrap-anywhere" role="alert">
                  {!actions.online
                    ? t('connection.offline')
                    : actions.error instanceof Error
                      ? actions.error.message
                      : t('common.couldNotCompleteTheAction')}
                </p>
              </Show>
            </div>
            <footer class="gh-dialog-foot">
              <button
                type="button"
                class="gh-btn gh-btn-quiet"
                disabled={actions.writing}
                onClick={actions.close}
              >
                {t('common.cancel')}
              </button>
              <Show
                when={actions.plan}
                keyed
                fallback={
                  <button
                    type="submit"
                    data-commit-check={action !== 'branch' ? true : undefined}
                    data-commit-create-branch={
                      action === 'branch' ? true : undefined
                    }
                    class="gh-btn gh-btn-primary"
                    disabled={!actions.ready}
                  >
                    {action === 'branch'
                      ? t(actions.busy ? 'common.saving' : 'files.createBranch')
                      : actions.busy
                        ? t('common.loading')
                        : t('commits.check')}
                  </button>
                }
              >
                {(plan) => (
                  <>
                    <button
                      type="button"
                      disabled={actions.busy}
                      class="gh-btn"
                      onClick={actions.edit}
                    >
                      {t('review.edit')}
                    </button>
                    <button
                      type="button"
                      data-commit-confirm
                      class="gh-btn gh-btn-primary"
                      disabled={!actions.ready}
                      onClick={() => void actions.submit(plan)}
                    >
                      {actions.writing
                        ? t('common.saving')
                        : t(`commits.${action}`)}
                    </button>
                  </>
                )}
              </Show>
            </footer>
          </form>
        </GlassDialog>
      )}
    </Show>
  );
}
