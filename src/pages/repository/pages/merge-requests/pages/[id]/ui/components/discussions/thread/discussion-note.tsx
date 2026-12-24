import { withPropsViewModel } from 'mobx-view-model-solid';
import { mergeProps } from 'solid-js';
import {
  canEditGitLabNote,
  getDiscussionNoteKey,
} from '@/shared/lib/gitlab/discussions/note-permissions';
import { t } from '@/shared/lib/i18n';
import { readReviewNote } from '@/shared/lib/reviewed-files/note';
import { derived } from '@/shared/lib/solid/dom';
import { Pencil, TrashBin } from '@/shared/lib/solid/icons';
import { GitlabCommentEditor } from '@/shared/ui/gitlab-comment-editor/ui';
import { GitLabMarkdown } from '@/shared/ui/gitlab-markdown/ui';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
import {
  DiscussionNoteVM,
  formatDiscussionDate,
} from '../../../../model/merge-request-discussions';
import { AuthorAvatar } from './author-avatar';
export const DiscussionNote = withPropsViewModel(
  DiscussionNoteVM,
  ({ model }) => {
    const _values = mergeProps(
      {
        currentUserId: null,
      },
      () => model.payload,
    );
    const authorName = derived(
      () => _values.note.author?.name ?? t('review.unknown'),
    );
    const authorUsername = derived(() => _values.note.author?.username ?? '');
    const canEdit = derived(() =>
      canEditGitLabNote(_values.note, _values.currentUserId),
    );
    const noteKey = derived(() =>
      getDiscussionNoteKey(_values.discussionId, _values.note.id),
    );
    const isSaving = derived(() => _values.updatingNoteKey === noteKey.value);
    const isDeleting = derived(() => _values.deletingNoteKey === noteKey.value);
    const noteDeleteError = derived(() =>
      _values.deleteNoteErrorKey === noteKey.value
        ? _values.deleteNoteError
        : null,
    );
    return (
      <div class="mr-discussion-note" data-mr-note-id={_values.note.id}>
        {_values.showAvatar && <AuthorAvatar note={_values.note} />}

        <div class="flex min-w-0 flex-1 flex-col gap-2">
          <header class="flex items-start gap-2">
            <div class="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <GitlabUserPopover
                className="font-semibold text-fg-default text-sm"
                user={_values.note.author}
                connection={_values.markdownScope.connection}
              >
                {authorName.value}
              </GitlabUserPopover>
              {authorUsername.value && (
                <span class="break-all text-[13px] text-fg-muted">
                  @{authorUsername.value}
                </span>
              )}
              <time
                class="text-fg-muted text-xs"
                dateTime={_values.note.created_at}
              >
                {formatDiscussionDate(_values.note.created_at)}
              </time>
            </div>

            {canEdit.value && !model.editor.isEditing && (
              <div class="flex shrink-0 items-center gap-1">
                {_values.onUpdateDiscussionNote && (
                  <button
                    class="inline-flex cursor-pointer items-center justify-center rounded-md p-1 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-slate-800 dark:hover:text-slate-300"
                    type="button"
                    title={t('review.edit')}
                    aria-label={t('review.editComment')}
                    disabled={Boolean(
                      _values.updatingNoteKey || _values.deletingNoteKey,
                    )}
                    onClick={model.editor.start}
                  >
                    <Pencil width={14} height={14} />
                  </button>
                )}
                {_values.onDeleteDiscussionNote && (
                  <button
                    class="inline-flex cursor-pointer items-center justify-center rounded-md p-1 text-slate-500 transition hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-red-950 dark:hover:text-red-300"
                    type="button"
                    title={
                      isDeleting.value
                        ? t('review.deleting')
                        : t('review.delete')
                    }
                    aria-label={t('review.deleteComment')}
                    disabled={Boolean(
                      _values.updatingNoteKey || _values.deletingNoteKey,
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
                projectId={_values.markdownScope.projectId}
                className="text-sm"
                defaultValue={model.editor.initialEditBody}
                onChange={model.editor.changeBody}
                rows={3}
                disabled={isSaving.value}
              />

              {_values.updateNoteError && model.editor.isEditing && (
                <div class="mt-2 text-[13px] text-red-700 dark:text-red-300">
                  {_values.updateNoteError}
                </div>
              )}

              <div class="mt-2.5 flex gap-2">
                <button
                  class="glass-primary rounded-lg px-3.5 py-2 font-semibold text-[13px]"
                  type="button"
                  disabled={isSaving.value || !model.editor.hasEditBody}
                  onClick={() => {
                    void model.editor.save();
                  }}
                >
                  {isSaving.value ? t('common.saving2') : t('common.save')}
                </button>
                <button
                  class="glass-control rounded-lg px-3.5 py-2 font-semibold text-[13px]"
                  type="button"
                  disabled={isSaving.value}
                  onClick={model.editor.cancel}
                >
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          ) : (
            <GitLabMarkdown
              {..._values.markdownScope}
              text={
                readReviewNote(_values.note.body)?.message ?? _values.note.body
              }
              className="min-w-0 max-w-full text-fg-default"
            />
          )}

          {noteDeleteError.value && (
            <div class="text-[13px] text-red-700 dark:text-red-300">
              {noteDeleteError.value}
            </div>
          )}
        </div>
      </div>
    );
  },
);
