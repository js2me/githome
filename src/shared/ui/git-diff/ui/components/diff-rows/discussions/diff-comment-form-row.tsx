import { withPropsViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { FileCode } from '@/shared/lib/solid/icons';
import { AddToReview } from '@/shared/ui/add-to-review/ui';
import { GitlabCommentEditor } from '@/shared/ui/gitlab-comment-editor/ui';
import { DiffCommentFormVM } from '../../../../model/discussion-rows';
export const DiffCommentFormRow = withPropsViewModel(
  DiffCommentFormVM,
  ({ model }) => {
    const submit = () => void model.submit();
    const error = () => model.review.error || model.payload.errorMessage;
    return (
      <div
        class="git-diff-discussion w-full min-w-0 max-w-full overflow-hidden"
        data-review-draft={model.payload.imageLabel ? 'image' : 'line'}
      >
        <div class="border-slate-200 border-t bg-info-surface px-3.5 py-3 dark:border-[var(--color-border-default)]">
          {model.payload.imageLabel && (
            <div class="mb-2 font-semibold text-fg-default text-xs">
              {model.payload.imageLabel}
            </div>
          )}
          {model.payload.rangeLabel && (
            <div class="mb-2 font-semibold text-blue-700 text-xs dark:text-blue-300">
              {t('diff.lineComment')} {model.payload.rangeLabel}
            </div>
          )}
          <GitlabCommentEditor
            inputRef={model.textareaRef}
            toolbarEnd={
              model.payload.suggestionLines && (
                <button
                  type="button"
                  class="gh-btn gh-btn-sm ms-auto max-w-full whitespace-normal [@media(pointer:coarse)]:min-h-11"
                  data-insert-suggestion
                  disabled={!model.canInsertSuggestion}
                  onClick={model.insertSuggestion}
                >
                  <FileCode aria-hidden="true" />
                  <span class="min-w-0 [overflow-wrap:anywhere]">
                    {t('suggestionEditor.insert')}
                  </span>
                </button>
              )
            }
            projectId={model.payload.markdownScope?.projectId ?? null}
            editorClassName="border-info-border"
            placeholder={t('diff.writeAComment')}
            defaultValue={model.initialBody}
            onChange={model.change}
            onUploadPending={
              model.payload.draftReview ? model.review.setUploading : undefined
            }
            onSubmitShortcut={submit}
            rows={3}
            disabled={model.payload.isSubmitting || model.review.saving}
          />

          {error() && (
            <div
              class="mt-2 text-[13px] text-red-700 dark:text-red-300"
              role="alert"
            >
              {error()}
            </div>
          )}

          <div
            class="mt-2.5 flex flex-wrap gap-2"
            data-suggestion-actions={model.payload.suggestionLines && ''}
          >
            <button
              class="cursor-pointer rounded-lg border border-brand bg-brand px-3.5 py-2 font-semibold text-[13px] text-brand-on enabled:hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
              type="button"
              aria-keyshortcuts="Control+Enter"
              disabled={!model.canSubmit}
              onClick={submit}
            >
              {model.payload.isSubmitting
                ? t('review.posting')
                : t('diff.comment')}
            </button>
            <AddToReview
              visible={model.review.visible}
              pending={model.review.pending}
              disabled={!model.canSubmit}
              onClick={() => void model.submit(true)}
            />
            <button
              class="cursor-pointer rounded-lg border border-slate-200 bg-white px-3.5 py-2 font-semibold text-[13px] text-slate-700 enabled:hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-gray-900 dark:text-slate-200 dark:enabled:hover:bg-slate-800"
              type="button"
              disabled={model.payload.isSubmitting || model.review.blocked}
              onClick={() => {
                model.review.clearError();
                model.payload.onCancel();
              }}
            >
              {t('common.cancel')}
            </button>
          </div>
        </div>
      </div>
    );
  },
);
