import { withPropsViewModel } from 'mobx-view-model-react';
import type { ReactNode } from 'react';
import { t } from '@/shared/lib/i18n';
import { GitlabCommentEditor } from '@/shared/ui/gitlab-comment-editor/ui';
import { DiscussionReplyVM } from '../../../../model/discussions/discussion-reply';

export const DiscussionReply = withPropsViewModel<
  DiscussionReplyVM,
  DiscussionReplyVM['payload'] & { secondaryAction?: ReactNode }
>(DiscussionReplyVM, ({ model, projectId, secondaryAction }) => {
  const { isBusy, error } = model;
  const submit = () => void model.submit();
  return (
    <form
      className="mr-discussion-reply-form grid w-full min-w-0 gap-2.5"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <GitlabCommentEditor
        projectId={projectId}
        className="text-sm"
        aria-label={t('diff.writeAReply')}
        aria-invalid={Boolean(error)}
        placeholder={t('diff.writeAReply')}
        value={model.body}
        onChange={model.changeBody}
        onSubmitShortcut={submit}
        rows={2}
        disabled={isBusy}
      />
      {error && (
        <p className="text-red-700 text-sm dark:text-red-300" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          className="glass-primary mr-discussion-footer-action rounded-md px-2.5 py-1.5 font-semibold text-xs"
          type="submit"
          aria-keyshortcuts="Control+Enter"
          disabled={!model.canSubmit}
        >
          {isBusy ? t('review.posting') : t('diff.reply')}
        </button>
        {secondaryAction}
      </div>
    </form>
  );
});
