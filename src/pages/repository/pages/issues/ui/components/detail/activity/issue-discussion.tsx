import { withPropsViewModel } from 'mobx-view-model-solid';
import { createMemo } from 'solid-js';
import { addIssueComment } from '@/shared/api/gitlab/endpoints/issues/activity';
import { t } from '@/shared/lib/i18n';
import { IssueDiscussionVM } from '../../../../model/detail/activity/issue-discussion';
import { IssueComment } from './issue-comment';
import { IssueCommentForm } from './issue-comment-form';
export const IssueDiscussion = withPropsViewModel(
  IssueDiscussionVM,
  (props) => {
    const model = props.model;
    const className = createMemo(() =>
      props.thread.notes.every((note) => note.system)
        ? 'space-y-2 border-border-default border-l pl-3'
        : 'space-y-3 rounded-lg border border-border-default p-3',
    );
    return (
      <div class={className()}>
        {props.thread.notes
          .filter((note) => props.showSystem || !note.system)
          .map((note) => (
            <IssueComment
              scope={props.scope}
              target={props.target}
              threadId={
                props.thread.individual_note ? undefined : props.thread.id
              }
              note={note}
              projectPath={props.projectPath}
              viewerId={props.viewerId}
              reload={props.reload}
            />
          ))}
        {!props.thread.individual_note &&
          !props.thread.notes[0]?.system &&
          (model.reply ? (
            <IssueCommentForm
              scope={props.scope}
              label={t('issues.reply')}
              save={(body) =>
                addIssueComment(
                  props.scope.connection,
                  props.target,
                  body,
                  props.thread.id,
                )
              }
              onSaved={() => {
                model.setReply(false);
                props.reload();
              }}
              onCancel={() => model.setReply(false)}
            />
          ) : (
            <button
              type="button"
              class="glass-control issue-button"
              onClick={() => model.setReply(true)}
            >
              {t('issues.reply')}
            </button>
          ))}
      </div>
    );
  },
);
