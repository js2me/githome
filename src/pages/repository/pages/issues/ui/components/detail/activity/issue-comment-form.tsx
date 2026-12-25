import { withPropsViewModel } from 'mobx-view-model-solid';
import { createUniqueId } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { IssueCommentFormVM } from '../../../../model/detail/activity/issue-comment-form';
import { IssueError } from '../../issue-error';
import { IssueMarkdownEditor } from '../../issue-markdown-editor';
export const IssueCommentForm = withPropsViewModel(
  IssueCommentFormVM,
  (props) => {
    const model = props.model;
    const id = createUniqueId();
    return (
      <form
        class="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!model.body.trim()) return;
          void model.action.run(
            () => props.save(model.body, model.thread),
            () => {
              model.setBody('');
              props.onSaved();
            },
          );
        }}
      >
        <IssueMarkdownEditor
          scope={props.scope}
          id={id}
          label={props.label}
          value={model.body}
          onChange={model.setBody}
          pending={model.action.pending}
        />
        {props.allowThread && (
          <label class="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={model.thread}
              disabled={model.action.pending}
              onChange={(event) => model.setThread(event.target.checked)}
            />
            {t('issues.startThread')}
          </label>
        )}
        <div class="flex flex-wrap gap-2">
          <button
            class="glass-primary issue-primary"
            type="submit"
            disabled={model.action.pending || !model.body.trim()}
          >
            {model.action.pending
              ? t('common.saving')
              : props.initial
                ? t('common.save')
                : props.label}
          </button>
          {props.onCancel && (
            <button
              class="glass-control issue-button"
              type="button"
              disabled={model.action.pending}
              onClick={props.onCancel}
            >
              {t('common.cancel')}
            </button>
          )}
        </div>
        <IssueError error={model.action.error} />
      </form>
    );
  },
);
