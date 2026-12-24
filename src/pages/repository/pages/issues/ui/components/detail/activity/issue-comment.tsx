import { withPropsViewModel } from 'mobx-view-model-solid';
import {
  deleteIssueComment,
  editIssueComment,
} from '@/shared/api/gitlab/endpoints/issues/activity';
import { getLocale, t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { GitLabMarkdown } from '@/shared/ui/gitlab-markdown/ui';
import { IssueCommentVM } from '../../../../model/detail/activity/issue-comment';
import { IssuePerson } from '../../board/issue-person';
import { IssueError } from '../../issue-error';
import { IssueCommentForm } from './issue-comment-form';
export const IssueComment = withPropsViewModel(IssueCommentVM, (_props) => {
  const model = _props.model;
  const canEdit = derived(
    () =>
      !_props.note.system &&
      (_props.note.can_update ??
        (_props.viewerId != null &&
          _props.viewerId === _props.note.author?.id)),
  );
  const markdown = (
    <GitLabMarkdown
      connection={_props.scope.connection}
      projectId={_props.scope.projectId}
      projectPath={_props.projectPath ?? ''}
      text={_props.note.body}
    />
  );
  return (
    <article id={`note_${_props.note.id}`} class="min-w-0 space-y-2 text-sm">
      <header class="flex flex-wrap items-center gap-2 text-fg-muted text-xs">
        {_props.note.author && (
          <IssuePerson
            user={_props.note.author}
            connection={_props.scope.connection}
          />
        )}
        <time dateTime={_props.note.created_at}>
          {new Date(_props.note.created_at).toLocaleString(getLocale())}
        </time>
        {canEdit.value && !model.editing && (
          <div class="ml-auto flex gap-2">
            <button
              type="button"
              class="glass-control issue-button"
              disabled={model.action.pending}
              onClick={() => model.setEditing(true)}
            >
              {t('review.editComment')}
            </button>
            <button
              type="button"
              class="glass-control issue-button"
              disabled={model.action.pending}
              onClick={() => {
                if (
                  window.confirm(
                    t('common.deleteThisCommentThisCannotBeUndone'),
                  )
                )
                  void model.action.run(
                    () =>
                      deleteIssueComment(
                        _props.scope.connection,
                        _props.target,
                        _props.note.id,
                        _props.threadId,
                      ),
                    _props.reload,
                  );
              }}
            >
              {t('review.deleteComment')}
            </button>
          </div>
        )}
      </header>
      {model.editing ? (
        <IssueCommentForm
          scope={_props.scope}
          label={t('review.editComment')}
          initial={_props.note.body}
          save={(body) =>
            editIssueComment(
              _props.scope.connection,
              _props.target,
              _props.note.id,
              body,
              _props.threadId,
            )
          }
          onSaved={() => {
            model.setEditing(false);
            _props.reload();
          }}
          onCancel={() => model.setEditing(false)}
        />
      ) : (
        markdown
      )}
      <IssueError error={model.action.error} />
    </article>
  );
});
