import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { GitlabCommentEditor } from '@/shared/ui/gitlab-comment-editor/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { MergeRequestCommentFormVM } from '../../../model/merge-request-comment-form';

export const MergeRequestCommentForm = withPropsViewModel(
  MergeRequestCommentFormVM,
  ({ model }) => {
    const { projectId, canComment, isSubmitting, submitError } = model.payload;
    const { body } = model;
    const canSubmit = !isSubmitting && !!body.trim();
    const submit = () => {
      if (canSubmit) void model.submit();
    };
    if (!canComment) {
      return null;
    }

    return (
      <div className="glass-panel overflow-hidden rounded-xl">
        <div className="border-slate-200 border-b px-4 py-3 dark:border-slate-800">
          <h3 className="m-0 font-semibold text-slate-800 text-sm dark:text-slate-200">
            {t('review.mergeRequestComment')}
          </h3>
        </div>

        <div className="px-4 py-3.5">
          <GitlabCommentEditor
            projectId={projectId}
            className="min-h-[96px]"
            placeholder={t('review.writeAGeneralCommentOnThisMerge')}
            value={body}
            onChange={model.change}
            onSubmitShortcut={submit}
            rows={4}
            disabled={isSubmitting}
          />

          {submitError && (
            <div className="mt-2">
              <StatusMessage error>{submitError}</StatusMessage>
            </div>
          )}

          <div className="mt-3">
            <button
              className="glass-primary rounded-lg px-3.5 py-2 font-semibold text-[13px]"
              type="button"
              aria-keyshortcuts="Control+Enter"
              disabled={!canSubmit}
              onClick={submit}
            >
              {isSubmitting ? t('review.posting') : t('review.postComment')}
            </button>
          </div>
        </div>
      </div>
    );
  },
);
