import { withPropsViewModel } from 'mobx-view-model-solid';
import { mergeProps } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import {
  canEditGitLabNote,
  getDiscussionNoteKey,
} from '@/shared/lib/gitlab/discussions/note-permissions';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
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
    const _values = mergeProps(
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
      <article class={cn('flex min-w-0 gap-3', _values.isReply && 'sm:pl-11')}>
        <GitlabAvatar
          className="h-8 w-8 shrink-0 rounded-full object-cover"
          avatarUrl={_values.note.author?.avatar_url}
          name={authorName.value}
        />

        <div class="min-w-0 flex-1">
          <div class="mb-1 flex items-start gap-2 text-[13px]">
            <div class="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 [overflow-wrap:anywhere]">
              <GitlabUserPopover
                className="font-bold text-fg-default"
                user={_values.note.author}
                connection={_values.markdownScope?.connection}
              >
                {authorName.value}
              </GitlabUserPopover>
              {authorUsername.value && (
                <span class="font-normal text-slate-500">
                  @{authorUsername.value}
                </span>
              )}
              <time
                class="text-slate-400 text-xs"
                dateTime={_values.note.created_at}
              >
                {formatRelativeTime(_values.note.created_at)}
              </time>
            </div>

            {canEdit.value && !model.editor.isEditing && (
              <div class="flex shrink-0 items-center gap-1">
                {_values.onUpdateNote && (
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
                {_values.onDeleteNote && (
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
          </div>

          {_values.resolvedBy && !_values.isReply && (
            <div class="mb-1.5 text-blue-600 text-xs dark:text-blue-400">
              {t('common.resolved2')}{' '}
              {formatRelativeTime(_values.note.updated_at)} —{' '}
              {_values.resolvedBy}
            </div>
          )}

          {model.editor.isEditing ? (
            <div>
              <GitlabCommentEditor
                projectId={_values.markdownScope?.projectId ?? null}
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

              <div class="mt-2.5 flex flex-wrap gap-2">
                <button
                  class="cursor-pointer rounded-lg border border-brand bg-brand px-3.5 py-2 font-semibold text-[13px] text-brand-on enabled:hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
                  type="button"
                  disabled={isSaving.value || !model.editor.hasEditBody}
                  onClick={() => {
                    void model.editor.save();
                  }}
                >
                  {isSaving.value ? t('common.saving2') : t('common.save')}
                </button>
                <button
                  class="cursor-pointer rounded-lg border border-slate-200 bg-white px-3.5 py-2 font-semibold text-[13px] text-slate-700 enabled:hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-gray-900 dark:text-slate-200 dark:enabled:hover:bg-slate-800"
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
              connection={_values.markdownScope?.connection ?? null}
              projectPath={_values.markdownScope?.projectPath ?? ''}
              projectId={_values.markdownScope?.projectId ?? 0}
              text={_values.note.body}
              className="min-w-0 max-w-full text-fg-default text-sm leading-relaxed"
            />
          )}

          {noteDeleteError.value && (
            <div class="mt-2 text-[13px] text-red-700 dark:text-red-300">
              {noteDeleteError.value}
            </div>
          )}
        </div>
      </article>
    );
  },
);
