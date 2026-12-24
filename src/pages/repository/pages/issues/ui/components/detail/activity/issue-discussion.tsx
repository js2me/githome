import { withPropsViewModel } from 'mobx-view-model-solid';
import { addIssueComment } from '@/shared/api/gitlab/endpoints/issues/activity';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { IssueDiscussionVM } from '../../../../model/detail/activity/issue-discussion';
import { IssueComment } from './issue-comment';
import { IssueCommentForm } from './issue-comment-form';
export const IssueDiscussion = withPropsViewModel(
  IssueDiscussionVM,
  (_props) => {
    const model = _props.model;
    const className = derived(() =>
      _props.thread.notes.every((note) => note.system)
        ? 'space-y-2 border-border-default border-l pl-3'
        : 'space-y-3 rounded-lg border border-border-default p-3',
    );
    return (
      <div class={className.value}>
        {_props.thread.notes
          .filter((note) => _props.showSystem || !note.system)
          .map((note) => (
            <IssueComment
              scope={_props.scope}
              target={_props.target}
              threadId={
                _props.thread.individual_note ? undefined : _props.thread.id
              }
              note={note}
              projectPath={_props.projectPath}
              viewerId={_props.viewerId}
              reload={_props.reload}
            />
          ))}
        {!_props.thread.individual_note &&
          !_props.thread.notes[0]?.system &&
          (model.reply ? (
            <IssueCommentForm
              scope={_props.scope}
              label={t('issues.reply')}
              save={(body) =>
                addIssueComment(
                  _props.scope.connection,
                  _props.target,
                  body,
                  _props.thread.id,
                )
              }
              onSaved={() => {
                model.setReply(false);
                _props.reload();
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
