import { withPropsViewModel } from 'mobx-view-model-react';
import {
  addIssueTodo,
  deleteIssue,
  setIssueSubscription,
  updateIssue,
} from '@/shared/api/gitlab/endpoints/issues/issues';
import { t } from '@/shared/lib/i18n';
import { IssueActionsVM } from '../../../model/detail/issue-actions';
import { IssueError } from '../issue-error';
import { IssueTransferForm } from './issue-transfer-form';

export const IssueActions = withPropsViewModel(
  IssueActionsVM,
  ({ model, scope, target, issue, onEdit, editing, reload }) => {
    const { action, todoAdded, setTodoAdded } = model;
    const { connection, workspace } = scope;
    const canEdit = issue.user?.can_edit !== false;
    const blocked = editing || action.pending;

    return (
      <div className="space-y-2 pt-2">
        <div className="flex flex-wrap gap-2">
          {canEdit && (
            <>
              <button
                type="button"
                className="glass-control issue-button"
                disabled={blocked}
                onClick={onEdit}
              >
                {t('review.edit')}
              </button>
              <button
                type="button"
                className="glass-control issue-button"
                disabled={blocked}
                onClick={() => {
                  void action.run(
                    () =>
                      updateIssue(connection, target, {
                        state_event:
                          issue.state === 'opened' ? 'close' : 'reopen',
                      }),
                    reload,
                  );
                }}
              >
                {t(
                  issue.state === 'opened'
                    ? 'issues.closeIssue'
                    : 'issues.reopen',
                )}
              </button>
            </>
          )}
          {issue.subscribed !== undefined && (
            <button
              type="button"
              className="glass-control issue-button"
              disabled={action.pending}
              onClick={() => {
                void action.run(
                  () =>
                    setIssueSubscription(connection, target, !issue.subscribed),
                  reload,
                );
              }}
            >
              {t(issue.subscribed ? 'issues.unsubscribe' : 'issues.subscribe')}
            </button>
          )}
          <button
            type="button"
            className="glass-control issue-button"
            disabled={action.pending || todoAdded}
            onClick={() => {
              void action.run(
                () => addIssueTodo(connection, target),
                () => setTodoAdded(true),
              );
            }}
          >
            {t(todoAdded ? 'issues.todoAdded' : 'issues.todo')}
          </button>
        </div>
        {!editing && (
          <details>
            <summary className="cursor-pointer text-fg-muted text-sm">
              {t('issues.moreActions')}
            </summary>
            <div className="mt-2 space-y-2">
              {canEdit && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="glass-control issue-button"
                    disabled={action.pending}
                    onClick={() => {
                      void action.run(
                        () =>
                          updateIssue(connection, target, {
                            discussion_locked: !issue.discussion_locked,
                          }),
                        reload,
                      );
                    }}
                  >
                    {t(
                      issue.discussion_locked ? 'issues.unlock' : 'issues.lock',
                    )}
                  </button>
                  <button
                    type="button"
                    className="glass-control issue-button text-red-600 dark:text-red-400"
                    disabled={action.pending}
                    onClick={() => {
                      if (
                        !window.confirm(
                          t('issues.confirmDelete', { iid: issue.iid }),
                        )
                      )
                        return;
                      void action.run(
                        () => deleteIssue(connection, target),
                        () =>
                          workspace.navigation.issues.remove(
                            target.projectId,
                            target.issueIid,
                          ),
                      );
                    }}
                  >
                    {t('review.delete')}
                  </button>
                </div>
              )}
              <IssueTransferForm
                scope={scope}
                target={target}
                canMove={canEdit}
              />
            </div>
          </details>
        )}
        <IssueError error={action.error} />
      </div>
    );
  },
);
