import { withPropsViewModel } from 'mobx-view-model-solid';
import { createUniqueId, mergeProps } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { IssueCommentFormVM } from '../../../../model/detail/activity/issue-comment-form';
import { IssueError } from '../../issue-error';
import { IssueMarkdownEditor } from '../../issue-markdown-editor';
export const IssueCommentForm = withPropsViewModel(
  IssueCommentFormVM,
  (_props) => {
    const _values = mergeProps(
      {
        initial: '',
        allowThread: false,
      },
      _props,
    );
    const model = _values.model;
    const id = createUniqueId();
    return (
      <form
        class="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!model.body.trim()) return;
          void model.action.run(
            () => _values.save(model.body, model.thread),
            () => {
              model.setBody('');
              _values.onSaved();
            },
          );
        }}
      >
        <IssueMarkdownEditor
          scope={_values.scope}
          id={id}
          label={_values.label}
          value={model.body}
          onChange={model.setBody}
          pending={model.action.pending}
        />
        {_values.allowThread && (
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
              : _values.initial
                ? t('common.save')
                : _values.label}
          </button>
          {_values.onCancel && (
            <button
              class="glass-control issue-button"
              type="button"
              disabled={model.action.pending}
              onClick={_values.onCancel}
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
