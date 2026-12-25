import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { Popup } from '@/shared/ui/popup/ui';
import { FilesPageVM } from '../../model/vm';
import { CommitsVirtualList } from './commits-virtual-list/commits-virtual-list';

const pickerButtonClassName =
  'glass-control inline-flex min-h-11 max-w-[min(100vw-12rem,320px)] items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-sm font-semibold lg:min-h-0';
export const CommitPicker = () => {
  const model = useViewModel(FilesPageVM);

  return (
    <div class="inline-flex flex-wrap items-center gap-1.5">
      <Popup
        isOpen={model.isCommitPickerOpen}
        onClose={model.closeCommitPicker}
        className="inline-flex"
      >
        <Popup.Trigger>
          {(setTriggerRef) => (
            <button
              ref={(element) => bindElement(element, () => setTriggerRef)}
              class={cn(
                pickerButtonClassName,
                model.isCommitPickerOpen &&
                  'border-[var(--glass-accent)] bg-[var(--glass-selected)] text-[var(--glass-accent)]',
              )}
              type="button"
              onClick={model.toggleCommitPicker}
              aria-expanded={model.isCommitPickerOpen}
              aria-haspopup="listbox"
              disabled={!model.branchRef}
            >
              <span class="min-w-0 truncate font-mono">
                {t('common.commit')}
              </span>
              <svg
                aria-hidden="true"
                class="h-3.5 w-3.5 shrink-0"
                viewBox="0 0 16 16"
                fill="currentColor"
              >
                <path d="M4.427 6.427a.75.75 0 0 1 1.06 0L8 8.94l2.513-2.513a.75.75 0 1 1 1.06 1.06l-3.043 3.043a.75.75 0 0 1-1.06 0L4.427 7.487a.75.75 0 0 1 0-1.06Z" />
              </svg>
            </button>
          )}
        </Popup.Trigger>

        <Popup.Panel
          ariaLabel={t('analytics.commits')}
          className="w-[420px] overflow-auto p-1"
          floating
        >
          {model.commitsModel.isLoading &&
            model.commitsModel.commits.length === 0 && (
              <p class="px-3 py-2 text-slate-500 text-sm">
                {t('files.loadingCommits')}
              </p>
            )}

          {model.commitsModel.status &&
            !model.commitsModel.isLoading &&
            model.commitsModel.commits.length === 0 && (
              <p
                class={cn(
                  'px-3 py-2 text-sm',
                  model.commitsModel.status.error
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-fg-muted',
                )}
              >
                {model.commitsModel.status.message}
              </p>
            )}

          {!model.commitsModel.isLoading &&
            !model.commitsModel.status &&
            model.commitsModel.commits.length === 0 && (
              <p class="px-3 py-2 text-slate-500 text-sm">
                {t('files.noCommitsFound')}
              </p>
            )}

          {model.commitsModel.commits.length > 0 && (
            <CommitsVirtualList
              commitsModel={model.commitsModel}
              onSelect={(commit) => {
                model.commitsModel.selectCommit(commit);
                model.closeCommitPicker();
              }}
            />
          )}
        </Popup.Panel>
      </Popup>
      <Show
        when={
          model.commitsModel.selectedCommitSha ??
          model.commitsModel.activeCommit?.id
        }
      >
        {(commitSha) => (
          <CommitFilesLink
            sha={commitSha()}
            label={model.commitsModel.activeCommit?.short_id}
            href={model.commitFilesHref(commitSha())}
            className="text-sm"
          />
        )}
      </Show>
    </div>
  );
};
