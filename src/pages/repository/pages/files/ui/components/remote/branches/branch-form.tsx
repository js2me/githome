import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, createUniqueId, For, Show } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { CodeFork, Lock, LockOpen, TrashBin } from '@/shared/lib/solid/icons';
import { FilesPageVM } from '../../../../model/vm';
import { NewBranchName } from '../new-branch-name';
import { BranchReview } from './branch-review';

export const BranchForm = (props: {
  mode: 'protect' | 'unprotect' | 'newBranch' | 'removeBranch' | 'removeMerged';
}) => {
  const model = useViewModel(FilesPageVM);
  const ops = model.operations;
  const mode = props.mode;
  const name = ops.target?.name ?? model.projectPath;
  const [confirm, setConfirm] = createSignal('');
  const suggestions = createUniqueId();
  const queued = () =>
    mode === 'removeMerged'
      ? ops.hasQueuedBranches
      : mode === 'removeBranch' && ops.hasChanges(name);
  const protection = mode === 'protect' || mode === 'unprotect';
  const ready = () =>
    protection
      ? !!ops.protection?.change
      : mode !== 'removeMerged' || !!ops.merged?.branches.length;
  const cancel = () => (ops.browser ? ops.open('branches') : ops.close());
  return (
    <form
      class="repository-remote-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready() && !queued())
          void ops.submit(new FormData(event.currentTarget));
      }}
    >
      <fieldset class="gh-dialog-body grid gap-4" disabled={ops.busy}>
        {mode === 'newBranch' ? (
          <>
            <label class="gh-field">
              {t('files.branch')}
              <NewBranchName />
            </label>
            <label class="gh-field">
              {t('files.from')}
              <input
                class="gh-input font-mono"
                type="text"
                name="ref"
                required
                pattern=".*\S.*"
                value={ops.target?.name ?? model.ref ?? ''}
                autocomplete="off"
                spellcheck={false}
                list={suggestions}
              />
              <datalist id={suggestions}>
                <For each={model.branchOptions}>
                  {(item) => <option value={item.name} />}
                </For>
              </datalist>
            </label>
          </>
        ) : (
          <>
            <BranchReview />
            <Show when={ready()}>
              <Show
                when={queued()}
                fallback={
                  <label class="gh-field wrap-anywhere">
                    {t(
                      protection ? 'files.confirmChange' : 'files.confirmName',
                      {
                        name,
                      },
                    )}
                    <input
                      class="gh-input font-mono"
                      type="text"
                      name="confirm"
                      required
                      autocomplete="off"
                      spellcheck={false}
                      data-initial-focus
                      onInput={(event) => setConfirm(event.currentTarget.value)}
                    />
                  </label>
                }
              >
                <p class="gh-error" role="alert">
                  {t('files.queuedWarning')}
                </p>
              </Show>
            </Show>
          </>
        )}
      </fieldset>
      <footer class="gh-dialog-foot">
        <button
          type="button"
          class="gh-btn gh-btn-quiet"
          disabled={ops.writing}
          onClick={cancel}
        >
          {t('common.cancel')}
        </button>
        <button
          type="submit"
          class={cn(
            'gh-btn',
            mode === 'newBranch' || mode === 'protect'
              ? 'gh-btn-primary'
              : 'gh-btn-danger',
          )}
          disabled={
            ops.busy ||
            !ready() ||
            (protection ? !ops.canProtect : !ops.writableProject) ||
            (mode !== 'newBranch' && ops.staleBranches) ||
            queued() ||
            (mode !== 'newBranch' && (!name || confirm() !== name))
          }
        >
          {mode === 'newBranch' ? (
            <CodeFork aria-hidden="true" />
          ) : mode === 'protect' ? (
            <Lock aria-hidden="true" />
          ) : mode === 'unprotect' ? (
            <LockOpen aria-hidden="true" />
          ) : (
            <TrashBin aria-hidden="true" />
          )}
          {t(mode === 'newBranch' ? 'files.createBranch' : `files.${mode}`)}
        </button>
      </footer>
    </form>
  );
};
