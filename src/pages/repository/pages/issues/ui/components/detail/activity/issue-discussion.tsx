import { withPropsViewModel } from 'mobx-view-model-react';
import { addIssueComment } from '@/shared/api/gitlab/endpoints/issues/activity';
import { t } from '@/shared/lib/i18n';
import { IssueDiscussionVM } from '../../../../model/detail/activity/issue-discussion';
import { IssueComment } from './issue-comment';
import { IssueCommentForm } from './issue-comment-form';

export const IssueDiscussion = withPropsViewModel(
  IssueDiscussionVM,
  ({
    model,
    scope,
    target,
    thread,
    projectPath,
    viewerId,
    showSystem,
    reload,
  }) => {
    const { reply, setReply } = model;
    const className = thread.notes.every((note) => note.system)
      ? 'space-y-2 border-border-default border-l pl-3'
      : 'space-y-3 rounded-lg border border-border-default p-3';
    return (
      <div className={className}>
        {thread.notes
          .filter((note) => showSystem || !note.system)
          .map((note) => (
            <IssueComment
              key={note.id}
              scope={scope}
              target={target}
              threadId={thread.individual_note ? undefined : thread.id}
              note={note}
              projectPath={projectPath}
              viewerId={viewerId}
              reload={reload}
            />
          ))}
        {!thread.individual_note &&
          !thread.notes[0]?.system &&
          (reply ? (
            <IssueCommentForm
              scope={scope}
              label={t('issues.reply')}
              save={(body) =>
                addIssueComment(scope.connection, target, body, thread.id)
              }
              onSaved={() => {
                setReply(false);
                reload();
              }}
              onCancel={() => setReply(false)}
            />
          ) : (
            <button
              type="button"
              className="glass-control issue-button"
              onClick={() => setReply(true)}
            >
              {t('issues.reply')}
            </button>
          ))}
      </div>
    );
  },
);
