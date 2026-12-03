import { withPropsViewModel } from 'mobx-view-model-react';
import { addIssueComment } from '@/shared/api/gitlab/endpoints/issues/activity';
import { t } from '@/shared/lib/i18n';
import { IssueActivityVM } from '../../../../model/detail/activity/issue-activity';
import { IssueError } from '../../issue-error';
import { IssueCommentForm } from './issue-comment-form';
import { IssueDiscussion } from './issue-discussion';

export const IssueActivity = withPropsViewModel(
  IssueActivityVM,
  ({ model, scope, target, projectPath, reloadIssue, viewerId }) => {
    const { discussions, showSystem, setShowSystem } = model;
    const { connection } = scope;
    const threads = discussions.data
      ?.filter((thread) =>
        thread.notes.some((note) => showSystem || !note.system),
      )
      .sort(
        (a, b) =>
          Date.parse(a.notes[0].created_at) - Date.parse(b.notes[0].created_at),
      );
    const reload = () => {
      discussions.reload();
      reloadIssue();
    };

    return (
      <section className="glass-panel issue-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">{t('issues.activity')}</h2>
          <label className="flex items-center gap-2 text-fg-muted text-sm">
            <input
              type="checkbox"
              checked={showSystem}
              onChange={(event) => setShowSystem(event.target.checked)}
            />
            {t('issues.showSystem')}
          </label>
        </div>
        {discussions.loading && !threads && (
          <p role="status" className="text-fg-muted text-sm">
            {t('common.loading')}
          </p>
        )}
        <IssueError error={discussions.error} retry={discussions.reload} />
        {threads?.length === 0 && (
          <p className="text-fg-muted text-sm">{t('issues.noActivity')}</p>
        )}
        <div className="space-y-3">
          {threads?.map((thread) => (
            <IssueDiscussion
              key={thread.id}
              scope={scope}
              target={target}
              thread={thread}
              projectPath={projectPath}
              viewerId={viewerId}
              showSystem={showSystem}
              reload={reload}
            />
          ))}
        </div>
        <IssueCommentForm
          scope={scope}
          label={t('issues.comment')}
          draft={model.discussionState}
          allowThread
          save={(body, thread) =>
            addIssueComment(connection, target, body, undefined, thread)
          }
          onSaved={reload}
        />
      </section>
    );
  },
);
