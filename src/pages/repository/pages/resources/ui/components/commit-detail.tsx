import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { GitDiff } from '@/shared/ui/git-diff/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { ProjectResourcePageVM } from '../../model/vm';
import { CommitActionDialog } from './commit/action-dialog';
import { CommitNavigation } from './commit/discussions/navigation';
import { CommitDiscussionPanel } from './commit/discussions/panel';
import { CommitHeader } from './commit/header';
import './commit/commit.css';

export const CommitDetail = () => {
  const model = useViewModel(ProjectResourcePageVM);
  const { commitInfo: info, diff, commitDiscussions: notes } = model;
  const changes = createMemo(
    () => diff.data?.pages.flatMap(({ items }) => items) ?? [],
  );
  return (
    <Show when={!!model.projectId && model.connection && model.commit}>
      <CommitHeader />
      <CommitActionDialog />
      <Show
        when={notes.key}
        keyed
        fallback={
          <StatusMessage error>{t('resources.diffError')}</StatusMessage>
        }
      >
        {(_key) => (
          <>
            <CommitNavigation />
            <Show when={notes.drafts.commentsOpen}>
              <CommitDiscussionPanel />
            </Show>
            <Show when={!notes.drafts.commentsOpen}>
              <Show when={diff.isLoading}>
                <StatusMessage>{t('common.loading')}</StatusMessage>
              </Show>
              <Show when={diff.error}>
                <StatusMessage error>
                  {t('resources.diffError')}
                  {info.target && (
                    <button
                      type="button"
                      class="gh-btn gh-btn-sm ms-2"
                      onClick={() => void diff.refetch()}
                    >
                      {t('common.retry')}
                    </button>
                  )}
                </StatusMessage>
              </Show>
              <Show when={changes().length > 0}>
                <Show
                  when={changes().some(
                    (file) => file.collapsed || file.too_large,
                  )}
                >
                  <p role="status" class="gh-hint">
                    {t('files.partialDiff')}
                  </p>
                </Show>
                <GitDiff
                  changes={changes()}
                  {...notes.threadActions}
                  discussions={notes.all}
                  drafts={notes.drafts.files}
                  replyDraft={notes.drafts.reply}
                  canComment={notes.canWrite && !!info.parents[0]}
                  canSuggest={false}
                  isSubmittingComment={!!notes.pending}
                  submitCommentError={
                    notes.failure?.change.kind === 'inline'
                      ? notes.failure.message
                      : null
                  }
                  onAddComment={notes.addInline}
                  onReplyThread={notes.canWrite ? notes.reply : undefined}
                  onClearSubmitError={notes.clearDiffError}
                  onUpdateDiscussionNote={
                    notes.canWrite ? notes.update : undefined
                  }
                  onDeleteDiscussionNote={
                    notes.canWrite ? notes.remove : undefined
                  }
                  imageReview={notes.imageReview}
                  navigationProjectId={info.target?.projectId}
                  baseRef={info.revisions?.baseRef}
                  headRef={info.revisions?.headRef}
                  loadFileContent={info.revisions?.loadFileContent}
                  loadFileImage={info.revisions?.loadFileImage}
                  loadRequestedPatch={info.revisions?.loadRequestedPatch}
                  openFileHref={(change) =>
                    info.fileHref(
                      change.deleted_file ? change.old_path : change.new_path,
                      change.deleted_file,
                    ) ?? null
                  }
                />
              </Show>
              <Show
                when={
                  diff.data &&
                  !changes().length &&
                  !diff.error &&
                  !diff.hasNextPage
                }
              >
                <p role="status" class="gh-hint">
                  {t('files.noChanges')}
                </p>
              </Show>
              <Show when={diff.hasNextPage}>
                <button
                  class="gh-btn"
                  type="button"
                  disabled={diff.isFetching}
                  onClick={() => void diff.fetchNextPage()}
                >
                  {t('environments.loadMore')}
                </button>
              </Show>
            </Show>
          </>
        )}
      </Show>
    </Show>
  );
};
