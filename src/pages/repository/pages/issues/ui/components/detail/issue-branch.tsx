import { withPropsViewModel } from 'mobx-view-model-solid';
import { createUniqueId, For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { CodeFork, Xmark } from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { IssueBranchVM } from '../../../model/detail/branch/issue-branch';
import type { SourceKind } from '../../../model/detail/branch/source';

export const IssueBranch = withPropsViewModel(IssueBranchVM, (props) => {
  const model = props.model;
  const title = createUniqueId();
  const suggestions = createUniqueId();
  let caller: HTMLElement | null = null;
  return (
    <GlassDialog
      className="gh-dialog w-lg text-sm"
      data-issue-branch-dialog
      aria-labelledby={title}
      closeOnBackdrop={!model.action.pending}
      ref={(node) => {
        if (!node) {
          const previous = caller;
          queueMicrotask(() => {
            if (previous?.isConnected) previous.focus({ preventScroll: true });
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
          node.querySelector<HTMLInputElement>('[name=branch]')?.focus();
      }}
      onCancel={(event) => {
        event.preventDefault();
        if (!model.action.pending) props.onClose();
      }}
      onClose={(event) => {
        if (!event.currentTarget.isConnected) return;
        if (model.action.pending) event.currentTarget.showModal();
        else props.onClose();
      }}
    >
      <header class="gh-dialog-head">
        <h2 id={title} class="gh-dialog-title">
          {t(
            props.issue.issue_type === 'task'
              ? 'issueBranch.task'
              : 'issueBranch.title',
            { iid: props.issue.iid },
          )}
        </h2>
        <button
          type="button"
          class="gh-btn gh-btn-icon gh-btn-quiet"
          aria-label={t('common.close')}
          onClick={props.onClose}
          disabled={model.action.pending}
        >
          <Xmark aria-hidden="true" />
        </button>
      </header>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          model.submit();
        }}
      >
        <fieldset
          class="gh-dialog-body grid gap-4"
          disabled={model.action.pending}
        >
          <p class="gh-hint wrap-anywhere">
            {props.project.path_with_namespace}
          </p>
          <label class="gh-field">
            {t('mrFilters.branch')}
            <input
              class="gh-input font-mono"
              name="branch"
              type="text"
              required
              autocomplete="off"
              spellcheck={false}
              value={model.name}
              aria-invalid={!!model.invalid || undefined}
              onInput={(event) => model.changeName(event.currentTarget.value)}
            />
            <Show
              when={model.invalid}
              fallback={
                <span class="gh-hint">
                  {t(
                    props.issue.issue_type === 'task'
                      ? 'issueBranch.taskPrefix'
                      : 'issueBranch.prefix',
                    { iid: props.issue.iid },
                  )}
                </span>
              }
            >
              <span class="gh-error" role="alert">
                {model.invalid}
              </span>
            </Show>
          </label>
          <Show when={props.issue.confidential}>
            <p class="gh-hint">{t('issueBranch.private')}</p>
          </Show>
          <Show
            when={!model.empty}
            fallback={
              <label class="flex items-start gap-2">
                <input
                  type="checkbox"
                  name="initialize"
                  required
                  class="mt-1 shrink-0"
                  checked={model.confirmed}
                  onChange={(event) =>
                    model.approve(event.currentTarget.checked)
                  }
                />
                <span class="wrap-anywhere">
                  {t('issueBranch.initialize', { branch: model.initialName })}
                </span>
              </label>
            }
          >
            <Show when={model.initialized}>
              <p role="status" class="gh-hint wrap-anywhere">
                {t('issueBranch.initialized', { branch: model.initialName })}
              </p>
            </Show>
            <div class="gh-field">
              <label for={`${suggestions}-ref`}>
                {t('issueBranch.source')}
              </label>
              <div class="flex min-w-0 flex-wrap gap-2">
                <select
                  class="gh-input w-auto!"
                  aria-label={t('issueBranch.kind')}
                  name="kind"
                  value={model.kind}
                  onChange={(event) =>
                    model.changeKind(event.currentTarget.value as SourceKind)
                  }
                >
                  <option value="branches">{t('files.branch')}</option>
                  <option value="tags">{t('versions.tag')}</option>
                  <option value="sha">SHA</option>
                </select>
                <input
                  class="gh-input min-w-0 flex-[1_1_11rem] font-mono"
                  name="source"
                  id={`${suggestions}-ref`}
                  list={model.kind === 'sha' ? undefined : suggestions}
                  type="text"
                  required
                  autocomplete="off"
                  spellcheck={false}
                  value={model.ref}
                  onInput={(event) =>
                    model.changeRef(event.currentTarget.value)
                  }
                />
                <datalist id={suggestions}>
                  <For each={model.options.data}>
                    {(item) => <option value={item.name} />}
                  </For>
                </datalist>
              </div>
              <Show when={model.options.error}>
                <span class="gh-hint">{t('mrFilters.manual')}</span>
              </Show>
            </div>
          </Show>
          <Show when={model.action.error}>
            {(error) => (
              <p class="gh-error wrap-anywhere" role="alert">
                {error() instanceof Error
                  ? (error() as Error).message
                  : t('common.couldNotCompleteTheAction')}
              </p>
            )}
          </Show>
        </fieldset>
        <footer class="gh-dialog-foot">
          <button
            type="button"
            class="gh-btn gh-btn-quiet"
            onClick={props.onClose}
            disabled={model.action.pending}
          >
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            class="gh-btn gh-btn-primary"
            disabled={!model.ready}
          >
            <CodeFork aria-hidden="true" />
            {t(model.action.pending ? 'common.loading' : 'files.createBranch')}
          </button>
        </footer>
      </form>
    </GlassDialog>
  );
});
