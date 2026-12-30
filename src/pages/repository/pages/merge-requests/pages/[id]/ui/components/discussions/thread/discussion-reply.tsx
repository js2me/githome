import { withPropsViewModel } from 'mobx-view-model-solid';
import type { JSX } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { AddToReview } from '@/shared/ui/add-to-review/ui';
import { GitlabCommentEditor } from '@/shared/ui/gitlab-comment-editor/ui';
import { InternalNoteLabel } from '@/shared/ui/internal-note-label/ui';
import { DiscussionReplyVM } from '../../../../model/discussions/discussion-reply';
export const DiscussionReply = withPropsViewModel<
  DiscussionReplyVM,
  DiscussionReplyVM['payload'] & {
    secondaryAction?: JSX.Element;
    internal?: boolean;
  }
>(DiscussionReplyVM, (props) => {
  const model = props.model;
  const submit = () => void model.submit();
  return (
    <form
      class="mr-discussion-reply-form grid w-full min-w-0 gap-2.5"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {props.internal && (
        <div>
          <InternalNoteLabel reply />
        </div>
      )}
      <GitlabCommentEditor
        inputRef={model.inputRef}
        projectId={props.projectId}
        className="text-sm"
        aria-label={t('diff.writeAReply')}
        aria-invalid={Boolean(model.error)}
        placeholder={t('diff.writeAReply')}
        value={model.body}
        onChange={model.changeBody}
        onUploadPending={model.review.setUploading}
        onSubmitShortcut={submit}
        toolbarEnd={
          !props.onClose &&
          Boolean(model.body) && (
            <button
              type="button"
              class="gh-btn gh-btn-sm gh-btn-quiet ms-auto"
              data-discard-reply
              disabled={model.isBusy || model.review.uploading}
              onClick={model.cancel}
            >
              {t('common.cancel')}
            </button>
          )
        }
        rows={2}
        disabled={model.isBusy}
      />
      {model.error && (
        <p class="text-red-700 text-sm dark:text-red-300" role="alert">
          {model.error}
        </p>
      )}
      <div class="mr-discussion-reply-actions flex flex-wrap gap-2">
        <button
          class="glass-primary mr-discussion-footer-action rounded-md px-2.5 py-1.5 font-semibold text-xs"
          type="submit"
          aria-keyshortcuts="Control+Enter"
          disabled={!model.canSubmit}
        >
          {model.isBusy && !model.review.saving
            ? t('review.posting')
            : t('diff.reply')}
        </button>
        <AddToReview
          visible={model.review.visible}
          disabled={!model.canSubmit}
          pending={model.review.pending}
          onClick={() => void model.submit(true)}
          onView={model.review.viewReply(props.discussionId)}
          onResolve={
            model.review.canResolveReply(props.discussionId)
              ? () => void model.submit(true, true)
              : undefined
          }
        />
        {props.onClose ? (
          <button
            class="gh-btn gh-btn-sm ms-auto mr-discussion-footer-action"
            type="button"
            disabled={model.isBusy || model.review.uploading}
            onClick={model.cancel}
          >
            {t('common.cancel')}
          </button>
        ) : (
          props.secondaryAction
        )}
      </div>
    </form>
  );
});
