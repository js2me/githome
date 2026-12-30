import { t } from '@/shared/lib/i18n';
import { AddToReview } from '@/shared/ui/add-to-review/ui';
import { GitlabCommentEditor } from '@/shared/ui/gitlab-comment-editor/ui';
import type { FileGitDiff } from '../../../model/file-git-diff';
export const FileCommentForm = (props: {
  model: FileGitDiff;
  isSubmitting: boolean;
  submitError: string | null;
}) => {
  const model = props.model;
  const { review } = model.comments;
  const disabled = () => props.isSubmitting || review.saving;
  const error = () => review.error || props.submitError;
  const canSubmit = () =>
    !disabled() && !review.uploading && model.draft.fileComment.hasBody;
  const submit = () => {
    if (canSubmit())
      void model.comments.submitFileComment(model.draft.fileComment.body);
  };
  return (
    <div
      class="border-slate-200 border-b bg-info-surface px-3.5 py-3 dark:border-[var(--color-border-default)]"
      data-review-draft="file"
    >
      <div class="mb-2 font-semibold text-blue-700 text-xs dark:text-blue-300">
        {t('diff.fileComment')}
      </div>
      <GitlabCommentEditor
        projectId={model.parent.payload.markdownScope?.projectId ?? null}
        editorClassName="border-info-border"
        placeholder={t('diff.writeACommentOnThisFile')}
        defaultValue={model.comments.initialFileCommentBody}
        onChange={model.comments.setFileCommentBody}
        onUploadPending={
          model.parent.payload.draftReview ? review.setUploading : undefined
        }
        onSubmitShortcut={submit}
        disabled={disabled()}
      />
      {error() && (
        <div class="mt-2 text-red-600 text-xs dark:text-red-300" role="alert">
          {error()}
        </div>
      )}
      <div class="mt-2 flex flex-wrap justify-end gap-2">
        <button
          class="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 text-xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-canvas-default dark:text-slate-300 dark:hover:bg-slate-800"
          type="button"
          disabled={disabled() || review.uploading}
          onClick={model.comments.cancelFileComment}
        >
          {t('common.cancel')}
        </button>
        <AddToReview
          visible={review.visible}
          pending={review.pending}
          disabled={!canSubmit()}
          onClick={() =>
            void model.comments.submitFileComment(
              model.draft.fileComment.body,
              true,
            )
          }
        />
        <button
          class="rounded-md bg-brand px-3 py-1.5 font-semibold text-brand-on text-xs transition enabled:hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
          type="button"
          aria-keyshortcuts="Control+Enter"
          disabled={!canSubmit()}
          onClick={submit}
        >
          {props.isSubmitting ? t('review.posting') : t('diff.post')}
        </button>
      </div>
    </div>
  );
};
