import { withPropsViewModel } from 'mobx-view-model-solid';
import { transferIssue } from '@/shared/api/gitlab/endpoints/issues/issues';
import { t } from '@/shared/lib/i18n';
import { IssueTransferFormVM } from '../../../model/detail/issue-transfer-form';
import { IssueError } from '../issue-error';
export const IssueTransferForm = withPropsViewModel(
  IssueTransferFormVM,
  (props) => {
    const model = props.model;

    return (
      <>
        {(() => {
          if (!model.mode)
            return (
              <div class="flex flex-wrap gap-2">
                {props.canMove && (
                  <button
                    class="glass-control issue-button"
                    type="button"
                    onClick={() => model.setMode('move')}
                  >
                    {t('issues.move')}
                  </button>
                )}
                <button
                  class="glass-control issue-button"
                  type="button"
                  onClick={() => model.setMode('clone')}
                >
                  {t('issues.clone')}
                </button>
              </div>
            );
          return (
            <form
              class="space-y-2"
              onSubmit={(event) => {
                event.preventDefault();
                const id = Number(model.project);
                if (
                  !Number.isSafeInteger(id) ||
                  id <= 0 ||
                  (model.mode === 'move' && id === props.target.projectId)
                )
                  return;
                void model.action.run(
                  () =>
                    transferIssue(
                      props.scope.connection,
                      props.target,
                      model.mode!,
                      id,
                      model.withNotes,
                    ),
                  (issue) => {
                    if (model.mode === 'move')
                      props.scope.workspace.navigation.issues.forget(
                        props.target.projectId,
                        props.target.issueIid,
                      );
                    props.scope.workspace.navigation.issues.open(
                      issue.project_id,
                      issue.iid,
                      issue.title,
                    );
                  },
                );
              }}
            >
              <label class="issue-field max-w-xs">
                {t('issues.destination')}
                <input
                  required
                  type="number"
                  min="1"
                  class="glass-input issue-input"
                  value={model.project}
                  onInput={(event) => model.setProject(event.target.value)}
                />
              </label>
              {model.mode === 'clone' && (
                <label class="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={model.withNotes}
                    onChange={(event) =>
                      model.setWithNotes(event.target.checked)
                    }
                  />
                  {t('issues.cloneNotes')}
                </label>
              )}
              <div class="flex flex-wrap gap-2">
                <button
                  class="glass-primary issue-primary"
                  disabled={
                    model.action.pending ||
                    !model.project ||
                    (model.mode === 'move' &&
                      Number(model.project) === props.target.projectId)
                  }
                  type="submit"
                >
                  {t(`issues.${model.mode}`)}
                </button>
                <button
                  class="glass-control issue-button"
                  disabled={model.action.pending}
                  type="button"
                  onClick={() => model.setMode(undefined)}
                >
                  {t('common.cancel')}
                </button>
              </div>
              <IssueError error={model.action.error} />
            </form>
          );
        })()}
      </>
    );
  },
);
