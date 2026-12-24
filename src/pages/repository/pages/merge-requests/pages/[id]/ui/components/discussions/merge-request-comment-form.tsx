import { withPropsViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { GitlabCommentEditor } from '@/shared/ui/gitlab-comment-editor/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { MergeRequestCommentFormVM } from '../../../model/merge-request-comment-form';
export const MergeRequestCommentForm = withPropsViewModel(
  MergeRequestCommentFormVM,
  ({ model }) => {
    const canSubmit = derived(
      () => !model.payload.isSubmitting && !!model.body.trim(),
    );
    const submit = () => {
      if (canSubmit.value) void model.submit();
    };
    return (
      <>
        {(() => {
          if (!model.payload.canComment) {
            return null;
          }
          return (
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
                  onSubmitShortcut={submit}
                  rows={4}
                  disabled={model.payload.isSubmitting}
                />

                {model.payload.submitError && (
                  <div class="mt-2">
                    <StatusMessage error>
                      {model.payload.submitError}
                    </StatusMessage>
                  </div>
                )}

                <div class="mt-3">
                  <button
                    class="glass-primary rounded-lg px-3.5 py-2 font-semibold text-[13px]"
                    type="button"
                    aria-keyshortcuts="Control+Enter"
                    disabled={!canSubmit.value}
                    onClick={submit}
                  >
                    {model.payload.isSubmitting
                      ? t('review.posting')
                      : t('review.postComment')}
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      </>
    );
  },
);
