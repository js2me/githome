import { withPropsViewModel } from 'mobx-view-model-react';
import {
  deleteIssueComment,
  editIssueComment,
} from '@/shared/api/gitlab/endpoints/issues/activity';
import { getLocale, t } from '@/shared/lib/i18n';
import { GitLabMarkdown } from '@/shared/ui/gitlab-markdown/gitlab-markdown';
import { IssueCommentVM } from '../../../model/detail/activity/issue-comment';
import { IssuePerson } from '../../board/issue-person';
import { IssueError } from '../../issue-error';
import { IssueCommentForm } from './issue-comment-form';

export const IssueComment = withPropsViewModel(
  IssueCommentVM,
  ({ model, scope, target, threadId, note, projectPath, viewerId, reload }) => {
    const { editing, action, setEditing } = model;
    const canEdit =
      !note.system &&
      (note.can_update ?? (viewerId != null && viewerId === note.author?.id));
    const markdown = (
      <GitLabMarkdown
        connection={scope.connection}
        projectId={scope.projectId}
        projectPath={projectPath ?? ''}
        text={note.body}
      />
    );
    return (
      <article id={`note_${note.id}`} className="min-w-0 space-y-2 text-sm">
        <header className="flex flex-wrap items-center gap-2 text-fg-muted text-xs">
          {note.author && (
            <IssuePerson user={note.author} connection={scope.connection} />
          )}
          <time dateTime={note.created_at}>
            {new Date(note.created_at).toLocaleString(getLocale())}
          </time>
          {canEdit && !editing && (
            <div className="ml-auto flex gap-2">
              <button
                type="button"
                className="glass-control issue-button"
                disabled={action.pending}
                onClick={() => setEditing(true)}
              >
                {t('review.editComment')}
              </button>
              <button
                type="button"
                className="glass-control issue-button"
                disabled={action.pending}
                onClick={() => {
                  if (
                    window.confirm(
                      t('common.deleteThisCommentThisCannotBeUndone'),
                    )
                  )
                    void action.run(
                      () =>
                        deleteIssueComment(
                          scope.connection,
                          target,
                          note.id,
                          threadId,
                        ),
                      reload,
                    );
                }}
              >
                {t('review.deleteComment')}
              </button>
            </div>
          )}
        </header>
        {editing ? (
          <IssueCommentForm
            scope={scope}
            label={t('review.editComment')}
            initial={note.body}
            save={(body) =>
              editIssueComment(
                scope.connection,
                target,
                note.id,
                body,
                threadId,
              )
            }
            onSaved={() => {
              setEditing(false);
              reload();
            }}
            onCancel={() => setEditing(false)}
          />
        ) : (
          markdown
        )}
        <IssueError error={action.error} />
      </article>
    );
  },
);
