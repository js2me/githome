import { withPropsViewModel } from 'mobx-view-model-solid';
import {
  deleteIssueComment,
  editIssueComment,
} from '@/shared/api/gitlab/endpoints/issues/activity';
import { getLocale, t } from '@/shared/lib/i18n';
import { GitLabMarkdown } from '@/shared/ui/gitlab-markdown/ui';
import { IssueCommentVM } from '../../../../model/detail/activity/issue-comment';
import { IssuePerson } from '../../board/issue-person';
import { IssueError } from '../../issue-error';
import { IssueCommentForm } from './issue-comment-form';
export const IssueComment = withPropsViewModel(IssueCommentVM, (props) => {
  const model = props.model;
  const canEdit = () =>
    !props.note.system &&
    (props.note.can_update ??
      (props.viewerId != null && props.viewerId === props.note.author?.id));
  const markdown = (
    <GitLabMarkdown
      connection={props.scope.connection}
      projectId={props.scope.projectId}
      projectPath={props.projectPath ?? ''}
      text={props.note.body}
    />
  );
  return (
    <article id={`note_${props.note.id}`} class="min-w-0 space-y-2 text-sm">
      <header class="flex flex-wrap items-center gap-2 text-fg-muted text-xs">
        {props.note.author && (
          <IssuePerson
            user={props.note.author}
            connection={props.scope.connection}
          />
        )}
        <time dateTime={props.note.created_at}>
          {new Date(props.note.created_at).toLocaleString(getLocale())}
        </time>
        {canEdit() && !model.editing && (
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
                        props.scope.connection,
                        props.target,
                        props.note.id,
                        props.threadId,
                      ),
                    props.reload,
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
          scope={props.scope}
          label={t('review.editComment')}
          initial={props.note.body}
          save={(body) =>
            editIssueComment(
              props.scope.connection,
              props.target,
              props.note.id,
              body,
              props.threadId,
            )
          }
          onSaved={() => {
            model.setEditing(false);
            props.reload();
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
