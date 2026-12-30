import { useViewModel, withPropsViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import {
  addIssueTodo,
  deleteIssue,
  setIssueSubscription,
  updateIssue,
} from '@/shared/api/gitlab/endpoints/issues/issues';
import { t } from '@/shared/lib/i18n';
import { CodeFork } from '@/shared/lib/solid/icons';
import { IssueActionsVM } from '../../../model/detail/issue-actions';
import { IssueDetailVM } from '../../../model/detail/issue-detail';
import { IssueError } from '../issue-error';
import { IssueBranch } from './issue-branch';
import { IssueTransferForm } from './issue-transfer-form';
export const IssueActions = withPropsViewModel(IssueActionsVM, (props) => {
  const model = props.model;
  const detail = useViewModel(IssueDetailVM);
  const canEdit = () => props.issue.user?.can_edit !== false;
  const blocked = () => props.editing || model.action.pending;
  return (
    <div class="space-y-2 pt-2">
      <div class="flex flex-wrap gap-2">
        {canEdit() && (
          <>
            <button
              type="button"
              class="glass-control issue-button"
              disabled={blocked()}
              onClick={props.onEdit}
            >
              {t('review.edit')}
            </button>
            <button
              type="button"
              class="glass-control issue-button"
              disabled={blocked()}
              onClick={() => {
                void model.action.run(
                  () =>
                    updateIssue(props.scope.connection, props.target, {
                      state_event:
                        props.issue.state === 'opened' ? 'close' : 'reopen',
                    }),
                  props.reload,
                );
              }}
            >
              {t(
                props.issue.state === 'opened'
                  ? 'issues.closeIssue'
                  : 'issues.reopen',
              )}
            </button>
          </>
        )}
        <Show when={model.branchProject}>
          <button
            type="button"
            class="gh-btn"
            disabled={blocked()}
            data-issue-branch
            onClick={() => model.setBranching(true)}
          >
            <CodeFork aria-hidden="true" />
            {t('files.createBranch')}
          </button>
          <Show when={model.branching}>
            <IssueBranch
              scope={props.scope}
              issue={props.issue}
              project={model.branchProject!}
              username={detail.viewer.data?.username}
              onClose={() => model.setBranching(false)}
            />
          </Show>
        </Show>
        {props.issue.subscribed !== undefined && (
          <button
            type="button"
            class="glass-control issue-button"
            disabled={model.action.pending}
            onClick={() => {
              void model.action.run(
                () =>
                  setIssueSubscription(
                    props.scope.connection,
                    props.target,
                    !props.issue.subscribed,
                  ),
                props.reload,
              );
            }}
          >
            {t(
              props.issue.subscribed
                ? 'issues.unsubscribe'
                : 'issues.subscribe',
            )}
          </button>
        )}
        <button
          type="button"
          class="glass-control issue-button"
          disabled={model.action.pending || model.todoAdded}
          onClick={() => {
            void model.action.run(
              () => addIssueTodo(props.scope.connection, props.target),
              () => model.setTodoAdded(true),
            );
          }}
        >
          {t(model.todoAdded ? 'issues.todoAdded' : 'issues.todo')}
        </button>
      </div>
      {!props.editing && (
        <details>
          <summary class="cursor-pointer text-fg-muted text-sm">
            {t('issues.moreActions')}
          </summary>
          <div class="mt-2 space-y-2">
            {canEdit() && (
              <div class="flex flex-wrap gap-2">
                <button
                  type="button"
                  class="glass-control issue-button"
                  disabled={model.action.pending}
                  onClick={() => {
                    void model.action.run(
                      () =>
                        updateIssue(props.scope.connection, props.target, {
                          discussion_locked: !props.issue.discussion_locked,
                        }),
                      props.reload,
                    );
                  }}
                >
                  {t(
                    props.issue.discussion_locked
                      ? 'issues.unlock'
                      : 'issues.lock',
                  )}
                </button>
                <button
                  type="button"
                  class="glass-control issue-button text-red-600 dark:text-red-400"
                  disabled={model.action.pending}
                  onClick={() => {
                    if (
                      !window.confirm(
                        t('issues.confirmDelete', {
                          iid: props.issue.iid,
                        }),
                      )
                    )
                      return;
                    void model.action.run(
                      () => deleteIssue(props.scope.connection, props.target),
                      () =>
                        props.scope.workspace.navigation.issues.remove(
                          props.target.projectId,
                          props.target.issueIid,
                        ),
                    );
                  }}
                >
                  {t('review.delete')}
                </button>
              </div>
            )}
            <IssueTransferForm
              scope={props.scope}
              target={props.target}
              canMove={canEdit()}
            />
          </div>
        </details>
      )}
      <IssueError error={model.action.error} />
    </div>
  );
});
