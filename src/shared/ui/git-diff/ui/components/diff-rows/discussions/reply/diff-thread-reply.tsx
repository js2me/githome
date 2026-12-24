import { t } from '@/shared/lib/i18n';
import { GitlabCommentEditor } from '@/shared/ui/gitlab-comment-editor/ui';
import type { DiffThreadVM } from '../../../../../model/discussion-rows';
export const DiffThreadReply = ({ model }: { model: DiffThreadVM }) => {
  return (
    <>
      {(() => {
        if (!model.payload.onReplyThread) return null;
        const { isReplying } = model;
        const isSubmittingReply =
          model.payload.replyingDiscussionId ===
          model.payload.thread.discussionId;
        const submit = () => {
          if (!isSubmittingReply) void model.submitReply();
        };
        const threadReplyError =
          model.payload.replyErrorDiscussionId ===
          model.payload.thread.discussionId
            ? model.payload.replyError
            : null;
        return (
          <div class="mt-3 border-slate-200 border-t pt-3 dark:border-slate-700">
            {isReplying ? (
              <div>
                <GitlabCommentEditor
                  projectId={model.payload.markdownScope?.projectId ?? null}
                  className="text-sm"
                  placeholder={t('diff.writeAReply')}
                  defaultValue={model.initialReplyBody}
                  onChange={model.changeReply}
                  onSubmitShortcut={submit}
                  rows={3}
                  disabled={isSubmittingReply}
                />
                {threadReplyError && (
                  <div class="mt-2 text-[13px] text-red-700 dark:text-red-300">
                    {threadReplyError}
                  </div>
                )}
                <div class="mt-2.5 flex flex-wrap gap-2">
                  <button
                    class="cursor-pointer rounded-lg border border-brand bg-brand px-3.5 py-2 font-semibold text-[13px] text-brand-on enabled:hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
                    type="button"
                    aria-keyshortcuts="Control+Enter"
                    disabled={isSubmittingReply || !model.hasReplyBody}
                    onClick={submit}
                  >
                    {isSubmittingReply ? t('review.posting') : t('diff.reply')}
                  </button>
                  <button
                    class="cursor-pointer rounded-lg border border-slate-200 bg-white px-3.5 py-2 font-semibold text-[13px] text-slate-700 enabled:hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-gray-900 dark:text-slate-200 dark:enabled:hover:bg-slate-800"
                    type="button"
                    disabled={isSubmittingReply}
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
        );
      })()}
    </>
  );
};
