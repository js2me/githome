import { withPropsViewModel } from 'mobx-view-model-react';
import { useId } from 'react';
import { t } from '@/shared/lib/i18n';
import { IssueCommentFormVM } from '../../../../model/detail/activity/issue-comment-form';
import { IssueError } from '../../issue-error';
import { IssueMarkdownEditor } from '../../issue-markdown-editor';

export const IssueCommentForm = withPropsViewModel(
  IssueCommentFormVM,
  ({
    model,
    scope,
    label,
    initial = '',
    allowThread = false,
    save,
    onSaved,
    onCancel,
  }) => {
    const { body, thread, action, setBody, setThread } = model;
    const id = useId();
    return (
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!body.trim()) return;
          void action.run(
            () => save(body, thread),
            () => {
              setBody('');
              onSaved();
            },
          );
        }}
      >
        <IssueMarkdownEditor
          scope={scope}
          id={id}
          label={label}
          value={body}
          onChange={setBody}
          pending={action.pending}
        />
        {allowThread && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={thread}
              disabled={action.pending}
              onChange={(event) => setThread(event.target.checked)}
            />
            {t('issues.startThread')}
          </label>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            className="glass-primary issue-primary"
            type="submit"
            disabled={action.pending || !body.trim()}
          >
            {action.pending
              ? t('common.saving')
              : initial
                ? t('common.save')
                : label}
          </button>
          {onCancel && (
            <button
              className="glass-control issue-button"
              type="button"
              disabled={action.pending}
              onClick={onCancel}
            >
              {t('common.cancel')}
            </button>
          )}
        </div>
        <IssueError error={action.error} />
      </form>
    );
  },
);
