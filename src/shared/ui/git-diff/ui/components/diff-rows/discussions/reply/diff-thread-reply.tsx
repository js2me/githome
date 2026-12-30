import { useViewModel } from 'mobx-view-model-solid';
import { internalNote } from '@/shared/lib/gitlab/discussions/internal';
import { t } from '@/shared/lib/i18n';
import { AddToReview } from '@/shared/ui/add-to-review/ui';
import { GitlabCommentEditor } from '@/shared/ui/gitlab-comment-editor/ui';
import { InternalNoteLabel } from '@/shared/ui/internal-note-label/ui';
import type { DiffThreadVM } from '../../../../../model/discussion-rows';
export const DiffThreadReply = () => {
  const model = useViewModel<DiffThreadVM>();

  const isSubmittingReply = () =>
    model.draft.sending ||
    model.payload.replyingDiscussionId === model.payload.thread.discussionId;
  const blocked = () => isSubmittingReply() || model.review.blocked;
  const submit = () => void model.submitReply();
  const threadReplyError = () =>
    model.review.error ||
    (model.payload.replyErrorDiscussionId === model.payload.thread.discussionId
      ? model.payload.replyError
      : null);

  return (
    <>
      {model.payload.onReplyThread && (
        <div class="mt-3 border-slate-200 border-t pt-3 dark:border-slate-700">
          {model.isReplying ? (
            <div>
              {internalNote(model.payload.thread.notes[0]) && (
                <div class="mb-2">
                  <InternalNoteLabel reply />
                </div>
              )}
              <GitlabCommentEditor
                projectId={model.payload.markdownScope?.projectId ?? null}
                className="text-sm"
                placeholder={t('diff.writeAReply')}
                defaultValue={model.initialReplyBody}
                value={model.payload.replyDraft?.body}
                onChange={model.changeReply}
                onUploadPending={
                  model.payload.draftReview
                    ? model.review.setUploading
                    : undefined
                }
                onSubmitShortcut={submit}
                rows={3}
                disabled={isSubmittingReply() || model.review.saving}
              />
              {threadReplyError() && (
                <div
                  class="mt-2 text-[13px] text-red-700 dark:text-red-300"
                  role="alert"
                >
                  {threadReplyError()}
                </div>
              )}
              <div class="mt-2.5 flex flex-wrap gap-2">
                <button
                  class="cursor-pointer rounded-lg border border-brand bg-brand px-3.5 py-2 font-semibold text-[13px] text-brand-on enabled:hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
                  type="button"
                  aria-keyshortcuts="Control+Enter"
                  disabled={blocked() || !model.hasReplyBody}
                  onClick={submit}
                >
                  {isSubmittingReply() ? t('review.posting') : t('diff.reply')}
                </button>
                <AddToReview
                  visible={model.review.visible}
                  pending={model.review.pending}
                  disabled={
                    blocked() ||
                    !model.hasReplyBody ||
                    !!model.payload.replyingDiscussionId ||
                    model.payload.resolvingDiscussionId ===
                      model.payload.thread.discussionId
                  }
                  onClick={() => void model.submitReply(true)}
                  onView={model.review.viewReply(
                    model.payload.thread.discussionId,
                  )}
                  onResolve={
                    model.review.canResolveReply(
                      model.payload.thread.discussionId,
                    )
                      ? () => void model.submitReply(true, true)
                      : undefined
                  }
                />
                <button
                  class="cursor-pointer rounded-lg border border-slate-200 bg-white px-3.5 py-2 font-semibold text-[13px] text-slate-700 enabled:hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-gray-900 dark:text-slate-200 dark:enabled:hover:bg-slate-800"
                  type="button"
                  disabled={blocked()}
                  onClick={model.cancelReply}
                >
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          ) : (
            <button
              class="cursor-pointer rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-700 text-xs transition hover:bg-slate-50 dark:border-slate-600 dark:bg-canvas-default dark:text-slate-300 dark:hover:bg-slate-800"
              type="button"
              onClick={model.startReply}
            >
              {t('diff.reply')}
            </button>
          )}
        </div>
      )}
    </>
  );
};
