import { withPropsViewModel } from 'mobx-view-model-solid';
import { createMemo, mergeProps } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import {
  canEditGitLabNote,
  getDiscussionNoteKey,
} from '@/shared/lib/gitlab/discussions/note-permissions';
import { t } from '@/shared/lib/i18n';
import { Pencil, TrashBin } from '@/shared/lib/solid/icons';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
import { GitlabCommentEditor } from '@/shared/ui/gitlab-comment-editor/ui';
import { GitLabMarkdown } from '@/shared/ui/gitlab-markdown/ui';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
import { InlineNoteVM } from '../../../../model/discussion-rows';
import { formatRelativeTime } from './format-relative-time';
export const InlineThreadNote = withPropsViewModel(
  InlineNoteVM,
  ({ model }) => {
    const values = mergeProps(
      {
        isReply: false,
        currentUserId: null,
        updatingNoteKey: null,
        deletingNoteKey: null,
        updateNoteError: null,
        deleteNoteErrorKey: null,
        deleteNoteError: null,
      },
      () => model.payload,
    );
    const authorName = createMemo(
      () => values.note.author?.name ?? t('review.unknown'),
    );
    const authorUsername = () => values.note.author?.username ?? '';
    const canEdit = () => canEditGitLabNote(values.note, values.currentUserId);
    const noteKey = createMemo(() =>
      getDiscussionNoteKey(values.discussionId, values.note.id),
    );
    const isSaving = () => values.updatingNoteKey === noteKey();
    const isDeleting = () => values.deletingNoteKey === noteKey();
    const noteDeleteError = () =>
      values.deleteNoteErrorKey === noteKey() ? values.deleteNoteError : null;
    return (
      <article class={cn('flex min-w-0 gap-3', values.isReply && 'sm:pl-11')}>
        <GitlabAvatar
          className="h-8 w-8 shrink-0 rounded-full object-cover"
          avatarUrl={values.note.author?.avatar_url}
          name={authorName()}
        />

        <div class="min-w-0 flex-1">
          <div class="mb-1 flex items-start gap-2 text-[13px]">
            <div class="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 [overflow-wrap:anywhere]">
              <GitlabUserPopover
                className="font-bold text-fg-default"
                user={values.note.author}
                connection={values.markdownScope?.connection}
              >
                {authorName()}
              </GitlabUserPopover>
              {authorUsername() && (
                <span class="font-normal text-slate-500">
                  @{authorUsername()}
                </span>
              )}
              <time
                class="text-slate-400 text-xs"
                dateTime={values.note.created_at}
              >
                {formatRelativeTime(values.note.created_at)}
              </time>
            </div>

            {canEdit() && !model.editor.isEditing && (
              <div class="flex shrink-0 items-center gap-1">
                {values.onUpdateNote && (
                  <button
                    class="inline-flex cursor-pointer items-center justify-center rounded-md p-1 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-slate-800 dark:hover:text-slate-300"
                    type="button"
                    title={t('review.edit')}
                    aria-label={t('review.editComment')}
                    disabled={Boolean(
                      values.updatingNoteKey || values.deletingNoteKey,
                    )}
                    onClick={model.editor.start}
                  >
                    <Pencil width={14} height={14} />
                  </button>
                )}
                {values.onDeleteNote && (
                  <button
                    class="inline-flex cursor-pointer items-center justify-center rounded-md p-1 text-slate-500 transition hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-red-950 dark:hover:text-red-300"
                    type="button"
                    title={
                      isDeleting() ? t('review.deleting') : t('review.delete')
                    }
                    aria-label={t('review.deleteComment')}
                    disabled={Boolean(
                      values.updatingNoteKey || values.deletingNoteKey,
                    )}
                    onClick={() => void model.editor.remove()}
                  >
                    <TrashBin width={14} height={14} />
                  </button>
                )}
              </div>
            )}
          </div>

          {values.resolvedBy && !values.isReply && (
            <div class="mb-1.5 text-blue-600 text-xs dark:text-blue-400">
              {t('common.resolved2')}{' '}
              {formatRelativeTime(values.note.updated_at)} — {values.resolvedBy}
            </div>
          )}

          {model.editor.isEditing ? (
            <div>
              <GitlabCommentEditor
                projectId={values.markdownScope?.projectId ?? null}
                className="text-sm"
                defaultValue={model.editor.initialEditBody}
                onChange={model.editor.changeBody}
                rows={3}
                disabled={isSaving()}
              />

              {values.updateNoteError && model.editor.isEditing && (
                <div class="mt-2 text-[13px] text-red-700 dark:text-red-300">
                  {values.updateNoteError}
                </div>
              )}

              <div class="mt-2.5 flex flex-wrap gap-2">
                <button
                  class="cursor-pointer rounded-lg border border-brand bg-brand px-3.5 py-2 font-semibold text-[13px] text-brand-on enabled:hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
                  type="button"
                  disabled={isSaving() || !model.editor.hasEditBody}
                  onClick={() => {
                    void model.editor.save();
                  }}
                >
                  {isSaving() ? t('common.saving2') : t('common.save')}
                </button>
                <button
                  class="cursor-pointer rounded-lg border border-slate-200 bg-white px-3.5 py-2 font-semibold text-[13px] text-slate-700 enabled:hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-gray-900 dark:text-slate-200 dark:enabled:hover:bg-slate-800"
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
              connection={values.markdownScope?.connection ?? null}
              projectPath={values.markdownScope?.projectPath ?? ''}
              projectId={values.markdownScope?.projectId ?? 0}
              text={values.note.body}
              className="min-w-0 max-w-full text-fg-default text-sm leading-relaxed"
            />
          )}

          {noteDeleteError() && (
            <div class="mt-2 text-[13px] text-red-700 dark:text-red-300">
              {noteDeleteError()}
            </div>
          )}
        </div>
      </article>
    );
  },
);
