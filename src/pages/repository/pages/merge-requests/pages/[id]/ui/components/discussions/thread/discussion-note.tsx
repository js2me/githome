import { Pencil, TrashBin } from '@gravity-ui/icons';
import { withPropsViewModel } from 'mobx-view-model-react';
import {
  canEditGitLabNote,
  getDiscussionNoteKey,
} from '@/shared/lib/gitlab/discussions/note-permissions';
import { t } from '@/shared/lib/i18n';
import {
  REVIEWED_FILES_EMOJI,
  readReviewedFiles,
} from '@/shared/lib/reviewed-files/note';
import { GitlabCommentEditor } from '@/shared/ui/gitlab-comment-editor';
import { GitLabMarkdown } from '@/shared/ui/gitlab-markdown/gitlab-markdown';
import { GitlabUserLink } from '@/shared/ui/gitlab-user-link';
import {
  DiscussionNoteVM,
  formatDiscussionDate,
} from '../../../../model/merge-request-discussions';
import { AuthorAvatar } from './author-avatar';

export const DiscussionNote = withPropsViewModel(
  DiscussionNoteVM,
  ({ model }) => {
    const {
      markdownScope,
      note,
      discussionId,
      showAvatar,
      currentUserId = null,
      onUpdateDiscussionNote,
      onDeleteDiscussionNote,
      updatingNoteKey,
      deletingNoteKey,
      updateNoteError,
      deleteNoteErrorKey,
      deleteNoteError,
    } = model.payload;
    const { editor } = model;
    const { isEditing, editBody } = editor;
    const authorName = note.author?.name ?? t('review.unknown');
    const authorUsername = note.author?.username ?? '';
    const canEdit = canEditGitLabNote(note, currentUserId);
    const noteKey = getDiscussionNoteKey(discussionId, note.id);
    const isSaving = updatingNoteKey === noteKey;
    const isDeleting = deletingNoteKey === noteKey;
    const noteDeleteError =
      deleteNoteErrorKey === noteKey ? deleteNoteError : null;
    return (
      <div className="mr-discussion-note" data-mr-note-id={note.id}>
        {showAvatar && <AuthorAvatar note={note} />}

        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <header className="flex items-start gap-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <GitlabUserLink
                className="font-semibold text-fg-default text-sm"
                user={note.author}
                connectionId={markdownScope.connection?.id}
              >
                {authorName}
              </GitlabUserLink>
              {authorUsername && (
                <span className="break-all text-[13px] text-fg-muted">
                  @{authorUsername}
                </span>
              )}
              <time
                className="text-fg-muted text-xs"
                dateTime={note.created_at}
              >
                {formatDiscussionDate(note.created_at)}
              </time>
            </div>

            {canEdit && !isEditing && (
              <div className="flex shrink-0 items-center gap-1">
                {onUpdateDiscussionNote && (
                  <button
                    className="inline-flex cursor-pointer items-center justify-center rounded-md p-1 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-slate-800 dark:hover:text-slate-300"
                    type="button"
                    title={t('review.edit')}
                    aria-label={t('review.editComment')}
                    disabled={Boolean(updatingNoteKey || deletingNoteKey)}
                    onClick={editor.start}
                  >
                    <Pencil width={14} height={14} />
                  </button>
                )}
                {onDeleteDiscussionNote && (
                  <button
                    className="inline-flex cursor-pointer items-center justify-center rounded-md p-1 text-slate-500 transition hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-red-950 dark:hover:text-red-300"
                    type="button"
                    title={
                      isDeleting ? t('review.deleting') : t('review.delete')
                    }
                    aria-label={t('review.deleteComment')}
                    disabled={Boolean(updatingNoteKey || deletingNoteKey)}
                    onClick={() => void editor.remove()}
                  >
                    <TrashBin width={14} height={14} />
                  </button>
                )}
              </div>
            )}
          </header>

          {isEditing ? (
            <div>
              <GitlabCommentEditor
                projectId={markdownScope.projectId}
                className="text-sm"
                value={editBody}
                onChange={editor.changeBody}
                rows={3}
                disabled={isSaving}
              />

              {updateNoteError && isEditing && (
                <div className="mt-2 text-[13px] text-red-700 dark:text-red-300">
                  {updateNoteError}
                </div>
              )}

              <div className="mt-2.5 flex gap-2">
                <button
                  className="glass-primary rounded-lg px-3.5 py-2 font-semibold text-[13px]"
                  type="button"
                  disabled={isSaving || !editBody.trim()}
                  onClick={() => {
                    void editor.save();
                  }}
                >
                  {isSaving ? t('common.saving2') : t('common.save')}
                </button>
                <button
                  className="glass-control rounded-lg px-3.5 py-2 font-semibold text-[13px]"
                  type="button"
                  disabled={isSaving}
                  onClick={editor.cancel}
                >
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          ) : (
            <GitLabMarkdown
              {...markdownScope}
              text={
                readReviewedFiles(note.body) ? REVIEWED_FILES_EMOJI : note.body
              }
              className="min-w-0 max-w-full text-fg-default"
            />
          )}

          {noteDeleteError && (
            <div className="text-[13px] text-red-700 dark:text-red-300">
              {noteDeleteError}
            </div>
          )}
        </div>
      </div>
    );
  },
);
