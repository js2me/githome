import { withPropsViewModel } from 'mobx-view-model-solid';
import type { JSX } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { GitlabCommentEditor } from '@/shared/ui/gitlab-comment-editor/ui';
import { DiscussionReplyVM } from '../../../../model/discussions/discussion-reply';
export const DiscussionReply = withPropsViewModel<
  DiscussionReplyVM,
  DiscussionReplyVM['payload'] & {
    secondaryAction?: JSX.Element;
  }
>(DiscussionReplyVM, (_props) => {
  const model = _props.model;
  const submit = () => void model.submit();
  return (
    <form
      class="mr-discussion-reply-form grid w-full min-w-0 gap-2.5"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <GitlabCommentEditor
        projectId={_props.projectId}
        className="text-sm"
        aria-label={t('diff.writeAReply')}
        aria-invalid={Boolean(model.error)}
        placeholder={t('diff.writeAReply')}
        value={model.body}
        onChange={model.changeBody}
        onSubmitShortcut={submit}
        rows={2}
        disabled={model.isBusy}
      />
      {model.error && (
        <p class="text-red-700 text-sm dark:text-red-300" role="alert">
          {model.error}
        </p>
      )}
      <div class="flex flex-wrap gap-2">
        <button
          class="glass-primary mr-discussion-footer-action rounded-md px-2.5 py-1.5 font-semibold text-xs"
          type="submit"
          aria-keyshortcuts="Control+Enter"
          disabled={!model.canSubmit}
        >
          {model.isBusy ? t('review.posting') : t('diff.reply')}
        </button>
        {_props.secondaryAction}
      </div>
    </form>
  );
});
