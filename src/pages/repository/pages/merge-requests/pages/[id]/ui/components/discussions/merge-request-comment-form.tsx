import { withPropsViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { AddToReview } from '@/shared/ui/add-to-review/ui';
import { GitlabCommentEditor } from '@/shared/ui/gitlab-comment-editor/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { MergeRequestCommentFormVM } from '../../../model/merge-request-comment-form';
export const MergeRequestCommentForm = withPropsViewModel(
  MergeRequestCommentFormVM,
  ({ model }) => {
    const submit = () => void model.submit();
    const error = () => model.review.error || model.payload.submitError;
    return (
      <>
        {model.payload.canComment && (
          <div class="glass-panel overflow-hidden rounded-xl">
            <div class="border-slate-200 border-b px-4 py-3 dark:border-slate-800">
              <h3 class="m-0 font-semibold text-slate-800 text-sm dark:text-slate-200">
                {t('review.mergeRequestComment')}
              </h3>
            </div>

            <div class="px-4 py-3.5">
              <GitlabCommentEditor
                projectId={model.payload.projectId}
                className="min-h-[96px]"
                placeholder={t('review.writeAGeneralCommentOnThisMerge')}
                value={model.body}
                onChange={model.change}
                onUploadPending={model.review.setUploading}
                onSubmitShortcut={submit}
                rows={4}
                disabled={model.payload.isSubmitting || model.review.saving}
              />

              {error() && (
                <div class="mt-2">
                  <StatusMessage error>{error()}</StatusMessage>
                </div>
              )}

              <div class="mt-3 flex flex-wrap gap-2">
                <button
                  class="glass-primary rounded-lg px-3.5 py-2 font-semibold text-[13px]"
                  type="button"
                  aria-keyshortcuts="Control+Enter"
                  disabled={!model.canSubmit}
                  onClick={submit}
                >
                  {model.payload.isSubmitting
                    ? t('review.posting')
                    : t('review.postComment')}
                </button>
                <AddToReview
                  visible={model.review.visible}
                  disabled={!model.canSubmit}
                  pending={model.review.pending}
                  onClick={() => void model.submit(true)}
                />
                {Boolean(model.body) && (
                  <button
                    type="button"
                    class="gh-btn gh-btn-sm ms-auto"
                    data-discard-general
                    disabled={
                      model.payload.isSubmitting || model.review.blocked
                    }
                    onClick={() => model.change('')}
                  >
                    {t('common.cancel')}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </>
    );
  },
);
