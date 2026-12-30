import { withPropsViewModel } from 'mobx-view-model-solid';
import { internalNote } from '@/shared/lib/gitlab/discussions/internal';
import {
  canEditGitLabNote,
  getDiscussionNoteKey,
} from '@/shared/lib/gitlab/discussions/note-permissions';
import { t } from '@/shared/lib/i18n';
import { readReviewNote } from '@/shared/lib/reviewed-files/note';
import { ArrowUturnCcwLeft, Pencil, TrashBin } from '@/shared/lib/solid/icons';
import { GitlabCommentEditor } from '@/shared/ui/gitlab-comment-editor/ui';
import { GitLabMarkdown } from '@/shared/ui/gitlab-markdown/ui';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
import { InternalNoteLabel } from '@/shared/ui/internal-note-label/ui';
import { ReviewSuggestionLink } from '@/shared/ui/review-suggestion-link/ui';
import {
  DiscussionNoteVM,
  formatDiscussionDate,
} from '../../../../model/merge-request-discussions';
import { AuthorAvatar } from './author-avatar';
export const DiscussionNote = withPropsViewModel(DiscussionNoteVM, (props) => {
  const model = props.model;
  const authorUsername = () => props.note.author?.username ?? '';
  const noteKey = () => getDiscussionNoteKey(props.discussionId, props.note.id);
  const isSaving = () => props.updatingNoteKey === noteKey();
  const noteDeleteError = () =>
    props.deleteNoteErrorKey === noteKey() ? props.deleteNoteError : null;
  return (
    <div
      class="mr-discussion-note"
      classList={{ 'rounded-md bg-amber-400/5 p-2': internalNote(props.note) }}
      data-mr-note-id={props.note.id}
    >
      {props.showAvatar && <AuthorAvatar note={props.note} />}

      <div class="flex min-w-0 flex-1 flex-col gap-2">
        <header class="flex items-start gap-2">
          <div class="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1.5">
            <GitlabUserPopover
              className="font-semibold text-fg-default text-sm"
              user={props.note.author}
              connection={props.markdownScope.connection}
            >
              {props.note.author?.name ?? t('review.unknown')}
            </GitlabUserPopover>
            {authorUsername() && (
              <span class="break-all text-[13px] text-fg-muted">
                @{authorUsername()}
              </span>
            )}
            <time
              class="text-fg-muted text-xs"
              dateTime={props.note.created_at}
            >
              {formatDiscussionDate(props.note.created_at)}
            </time>
            {internalNote(props.note) && <InternalNoteLabel />}
          </div>

          {props.onStartReply && !model.editor.isEditing && (
            <button
              class="gh-btn gh-btn-icon gh-btn-quiet gh-btn-sm"
              type="button"
              data-start-thread
              title={t('diff.reply')}
              aria-label={t('diff.reply')}
              disabled={Boolean(props.deletingNoteKey)}
              onClick={() => props.onStartReply?.()}
            >
              <ArrowUturnCcwLeft aria-hidden="true" />
            </button>
          )}
          {canEditGitLabNote(props.note, props.currentUserId ?? null) &&
            !model.editor.isEditing && (
              <div class="flex shrink-0 items-center gap-1">
                {props.onUpdateDiscussionNote && (
                  <button
                    class="inline-flex cursor-pointer items-center justify-center rounded-md p-1 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-slate-800 dark:hover:text-slate-300"
                    type="button"
                    title={t('review.edit')}
                    aria-label={t('review.editComment')}
                    disabled={Boolean(
                      props.updatingNoteKey || props.deletingNoteKey,
                    )}
                    onClick={model.editor.start}
                  >
                    <Pencil width={14} height={14} />
                  </button>
                )}
                {props.onDeleteDiscussionNote && (
                  <button
                    class="inline-flex cursor-pointer items-center justify-center rounded-md p-1 text-slate-500 transition hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-red-950 dark:hover:text-red-300"
                    type="button"
                    title={
                      props.deletingNoteKey === noteKey()
                        ? t('review.deleting')
                        : t('review.delete')
                    }
                    aria-label={t('review.deleteComment')}
                    disabled={Boolean(
                      props.updatingNoteKey || props.deletingNoteKey,
                    )}
                    onClick={() => void model.editor.remove()}
                  >
                    <TrashBin width={14} height={14} />
                  </button>
                )}
              </div>
            )}
        </header>

        {model.editor.isEditing ? (
          <div>
            <GitlabCommentEditor
              projectId={props.markdownScope.projectId}
              className="text-sm"
              defaultValue={model.editor.initialEditBody}
              onChange={model.editor.changeBody}
              rows={3}
              disabled={isSaving()}
            />

            {props.updateNoteError && model.editor.isEditing && (
              <div class="mt-2 text-[13px] text-red-700 dark:text-red-300">
                {props.updateNoteError}
              </div>
            )}

            <div class="mt-2.5 flex gap-2">
              <button
                class="glass-primary rounded-lg px-3.5 py-2 font-semibold text-[13px]"
                type="button"
                disabled={isSaving() || !model.editor.hasEditBody}
                onClick={() => {
                  void model.editor.save();
                }}
              >
                {isSaving() ? t('common.saving2') : t('common.save')}
              </button>
              <button
                class="glass-control rounded-lg px-3.5 py-2 font-semibold text-[13px]"
                type="button"
                disabled={isSaving()}
                onClick={model.editor.cancel}
              >
                {t('common.cancel')}
              </button>
            </div>
          </div>
        ) : (
          <GitLabMarkdown
            {...props.markdownScope}
            text={readReviewNote(props.note.body)?.message ?? props.note.body}
            className="min-w-0 max-w-full text-fg-default"
          />
        )}

        {!model.editor.isEditing && !!props.note.suggestions?.length && (
          <ReviewSuggestionLink noteId={props.note.id} />
        )}
        {noteDeleteError() && (
          <div class="text-[13px] text-red-700 dark:text-red-300">
            {noteDeleteError()}
          </div>
        )}
      </div>
    </div>
  );
});
