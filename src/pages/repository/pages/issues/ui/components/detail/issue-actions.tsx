import { withPropsViewModel } from 'mobx-view-model-solid';
import {
  addIssueTodo,
  deleteIssue,
  setIssueSubscription,
  updateIssue,
} from '@/shared/api/gitlab/endpoints/issues/issues';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { IssueActionsVM } from '../../../model/detail/issue-actions';
import { IssueError } from '../issue-error';
import { IssueTransferForm } from './issue-transfer-form';
export const IssueActions = withPropsViewModel(IssueActionsVM, (_props) => {
  const model = _props.model;
  const canEdit = derived(() => _props.issue.user?.can_edit !== false);
  const blocked = derived(() => _props.editing || model.action.pending);
  return (
    <div class="space-y-2 pt-2">
      <div class="flex flex-wrap gap-2">
        {canEdit.value && (
          <>
            <button
              type="button"
              class="glass-control issue-button"
              disabled={blocked.value}
              onClick={_props.onEdit}
            >
              {t('review.edit')}
            </button>
            <button
              type="button"
              class="glass-control issue-button"
              disabled={blocked.value}
              onClick={() => {
                void model.action.run(
                  () =>
                    updateIssue(_props.scope.connection, _props.target, {
                      state_event:
                        _props.issue.state === 'opened' ? 'close' : 'reopen',
                    }),
                  _props.reload,
                );
              }}
            >
              {t(
                _props.issue.state === 'opened'
                  ? 'issues.closeIssue'
                  : 'issues.reopen',
              )}
            </button>
          </>
        )}
        {_props.issue.subscribed !== undefined && (
          <button
            type="button"
            class="glass-control issue-button"
            disabled={model.action.pending}
            onClick={() => {
              void model.action.run(
                () =>
                  setIssueSubscription(
                    _props.scope.connection,
                    _props.target,
                    !_props.issue.subscribed,
                  ),
                _props.reload,
              );
            }}
          >
            {t(
              _props.issue.subscribed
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
              () => addIssueTodo(_props.scope.connection, _props.target),
              () => model.setTodoAdded(true),
            );
          }}
        >
          {t(model.todoAdded ? 'issues.todoAdded' : 'issues.todo')}
        </button>
      </div>
      {!_props.editing && (
        <details>
          <summary class="cursor-pointer text-fg-muted text-sm">
            {t('issues.moreActions')}
          </summary>
          <div class="mt-2 space-y-2">
            {canEdit.value && (
              <div class="flex flex-wrap gap-2">
                <button
                  type="button"
                  class="glass-control issue-button"
                  disabled={model.action.pending}
                  onClick={() => {
                    void model.action.run(
                      () =>
                        updateIssue(_props.scope.connection, _props.target, {
                          discussion_locked: !_props.issue.discussion_locked,
                        }),
                      _props.reload,
                    );
                  }}
                >
                  {t(
                    _props.issue.discussion_locked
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
                          iid: _props.issue.iid,
                        }),
                      )
                    )
                      return;
                    void model.action.run(
                      () => deleteIssue(_props.scope.connection, _props.target),
                      () =>
                        _props.scope.workspace.navigation.issues.remove(
                          _props.target.projectId,
                          _props.target.issueIid,
                        ),
                    );
                  }}
                >
                  {t('review.delete')}
                </button>
              </div>
            )}
            <IssueTransferForm
              scope={_props.scope}
              target={_props.target}
              canMove={canEdit.value}
            />
          </div>
        </details>
      )}
      <IssueError error={model.action.error} />
    </div>
  );
});
