import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { GitlabCommentEditor } from '@/shared/ui/gitlab-comment-editor';
import { DiscussionReplyVM } from '../../../../model/discussions/discussion-reply';

export const DiscussionReply = withPropsViewModel(
  DiscussionReplyVM,
  ({ model, projectId }) => {
    if (!model.isOpen) {
      return (
        <button
          className="glass-control mr-discussion-reply-button rounded-md px-2.5 py-1.5 font-semibold text-xs"
          type="button"
          ref={model.triggerRef}
          onClick={model.open}
        >
          {t('diff.reply')}
        </button>
      );
    }

    const { isBusy, error } = model;
    return (
      <form
        className="mr-discussion-reply-form grid min-w-0 gap-2.5"
        onSubmit={(event) => {
          event.preventDefault();
          void model.submit();
        }}
      >
        <GitlabCommentEditor
          projectId={projectId}
          inputRef={model.inputRef}
          className="text-sm"
          aria-label={t('diff.writeAReply')}
          aria-invalid={Boolean(error)}
          placeholder={t('diff.writeAReply')}
          value={model.body}
          onChange={model.changeBody}
          rows={3}
          disabled={isBusy}
        />
        {error && (
          <p className="text-red-700 text-sm dark:text-red-300" role="alert">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            className="glass-primary rounded-md px-2.5 py-1.5 font-semibold text-xs"
            type="submit"
            disabled={isBusy || !model.body.trim()}
          >
            {isBusy ? t('review.posting') : t('diff.reply')}
          </button>
          <button
            className="glass-control rounded-md px-2.5 py-1.5 font-semibold text-xs"
            type="button"
            disabled={isBusy}
            onClick={model.cancel}
          >
            {t('common.cancel')}
          </button>
        </div>
      </form>
    );
  },
);
