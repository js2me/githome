import { observer } from 'mobx-react-lite';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { Popup } from '@/shared/ui/popup/ui';
import type { FilesPageVM } from '../../model/vm';
import { CommitsVirtualList } from './commits-virtual-list/commits-virtual-list';

const pickerButtonClassName =
  'glass-control inline-flex min-h-11 max-w-[min(100vw-12rem,320px)] items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-sm font-semibold lg:min-h-0';

export const CommitPicker = observer(({ model }: { model: FilesPageVM }) => {
  const { commitsModel } = model;
  const { activeCommit, selectedCommitSha } = commitsModel;
  const sha = selectedCommitSha ?? activeCommit?.id;

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <Popup
        isOpen={model.isCommitPickerOpen}
        onClose={model.closeCommitPicker}
        className="inline-flex"
      >
        <Popup.Trigger>
          {(setTriggerRef) => (
            <button
              ref={setTriggerRef}
              className={cn(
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
              <span className="min-w-0 truncate font-mono">
                {t('common.commit')}
              </span>
              <svg
                aria-hidden
                className="h-3.5 w-3.5 shrink-0"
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
          {commitsModel.isLoading && commitsModel.commits.length === 0 && (
            <p className="px-3 py-2 text-slate-500 text-sm">
              {t('files.loadingCommits')}
            </p>
          )}

          {commitsModel.status &&
            !commitsModel.isLoading &&
            commitsModel.commits.length === 0 && (
              <p
                className={cn(
                  'px-3 py-2 text-sm',
                  commitsModel.status.error
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-fg-muted',
                )}
              >
                {commitsModel.status.message}
              </p>
            )}

          {!commitsModel.isLoading &&
            !commitsModel.status &&
            commitsModel.commits.length === 0 && (
              <p className="px-3 py-2 text-slate-500 text-sm">
                {t('files.noCommitsFound')}
              </p>
            )}

          {commitsModel.commits.length > 0 && (
            <CommitsVirtualList
              commitsModel={commitsModel}
              onSelect={(commit) => {
                commitsModel.selectCommit(commit);
                model.closeCommitPicker();
              }}
            />
          )}
        </Popup.Panel>
      </Popup>
      {sha && (
        <CommitFilesLink
          sha={sha}
          label={activeCommit?.short_id}
          href={model.commitFilesHref(sha)}
          className="text-sm"
        />
      )}
    </div>
  );
});
