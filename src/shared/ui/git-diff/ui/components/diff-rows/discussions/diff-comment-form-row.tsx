import { withPropsViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { GitlabCommentEditor } from '@/shared/ui/gitlab-comment-editor/ui';
import { DiffCommentFormVM } from '../../../../model/discussion-rows';
export const DiffCommentFormRow = withPropsViewModel(
  DiffCommentFormVM,
  ({ model }) => {
    const canSubmit = derived(
      () => !model.payload.isSubmitting && model.payload.draft.hasBody,
    );
    const submit = () => {
      if (!model.payload.isSubmitting && model.payload.draft.hasBody)
        model.payload.onSubmit(model.payload.draft.body);
    };
    return (
      <div
        class="git-diff-discussion w-full min-w-0 max-w-full overflow-hidden"
        data-review-draft="line"
      >
        <div class="border-slate-200 border-t bg-info-surface px-3.5 py-3 dark:border-[var(--color-border-default)]">
          {model.payload.rangeLabel && (
            <div class="mb-2 font-semibold text-blue-700 text-xs dark:text-blue-300">
              {t('diff.lineComment')} {model.payload.rangeLabel}
            </div>
          )}
          <GitlabCommentEditor
            inputRef={model.textareaRef}
            projectId={model.payload.markdownScope?.projectId ?? null}
            editorClassName="border-info-border"
            placeholder={t('diff.writeAComment')}
            defaultValue={model.initialBody}
            onChange={model.payload.setBody}
            onSubmitShortcut={submit}
            rows={3}
            disabled={model.payload.isSubmitting}
          />

          {model.payload.errorMessage && (
            <div class="mt-2 text-[13px] text-red-700 dark:text-red-300">
              {model.payload.errorMessage}
            </div>
          )}

          <div class="mt-2.5 flex flex-wrap gap-2">
            <button
              class="cursor-pointer rounded-lg border border-brand bg-brand px-3.5 py-2 font-semibold text-[13px] text-brand-on enabled:hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
              type="button"
              aria-keyshortcuts="Control+Enter"
              disabled={!canSubmit.value}
              onClick={submit}
            >
              {model.payload.isSubmitting
                ? t('review.posting')
                : t('diff.comment')}
            </button>
            <button
              class="cursor-pointer rounded-lg border border-slate-200 bg-white px-3.5 py-2 font-semibold text-[13px] text-slate-700 enabled:hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-gray-900 dark:text-slate-200 dark:enabled:hover:bg-slate-800"
              type="button"
              disabled={model.payload.isSubmitting}
              onClick={model.payload.onCancel}
            >
              {t('common.cancel')}
            </button>
          </div>
        </div>
      </div>
    );
  },
);
