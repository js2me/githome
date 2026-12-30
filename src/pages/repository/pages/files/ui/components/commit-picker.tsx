import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { ChevronDown, CodeCommit, Xmark } from '@/shared/lib/solid/icons';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { Popup } from '@/shared/ui/popup/ui';
import { FilesPageVM } from '../../model/vm';
import { CommitsVirtualList } from './commits-virtual-list/commits-virtual-list';

export const CommitPicker = () => {
  const model = useViewModel(FilesPageVM);

  return (
    <div class="repository-commit-picker inline-flex min-w-0 items-center gap-1.5">
      <Popup
        isOpen={model.isCommitPickerOpen}
        onClose={model.closeCommitPicker}
        className="inline-flex"
      >
        <Popup.Trigger>
          {(setTriggerRef) => (
            <button
              ref={(element) => bindElement(element, () => setTriggerRef)}
              class="gh-btn gh-btn-quiet"
              title={t('analytics.commits')}
              aria-label={t('analytics.commits')}
              type="button"
              onClick={model.toggleCommitPicker}
              aria-expanded={model.isCommitPickerOpen}
              aria-haspopup="listbox"
              disabled={!model.branchRef}
            >
              <CodeCommit aria-hidden="true" />
              <span>{t('common.commit')}</span>
              <ChevronDown aria-hidden="true" />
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
        keyed
      >
        {(commitSha) => (
          <CommitFilesLink
            sha={commitSha}
            label={model.commitsModel.activeCommit?.short_id}
            href={model.commitFilesHref(commitSha)}
            className="text-xs"
          />
        )}
      </Show>
      <Show when={model.commitsModel.selectedCommitSha}>
        <button
          type="button"
          class="gh-btn gh-btn-icon gh-btn-quiet gh-btn-sm"
          aria-label={t('files.returnToHead')}
          title={t('files.returnToHead')}
          onClick={model.commitsModel.reset}
        >
          <Xmark aria-hidden="true" />
        </button>
      </Show>
    </div>
  );
};
