import { withPropsViewModel } from 'mobx-view-model-react';
import { transferIssue } from '@/shared/api/gitlab/endpoints/issues/issues';
import { t } from '@/shared/lib/i18n';
import { IssueTransferFormVM } from '../../../model/detail/issue-transfer-form';
import { IssueError } from '../issue-error';

export const IssueTransferForm = withPropsViewModel(
  IssueTransferFormVM,
  ({ model, scope, target, canMove }) => {
    const {
      action,
      mode,
      project,
      withNotes,
      setMode,
      setProject,
      setWithNotes,
    } = model;
    const nav = scope.workspace.navigation.issues;
    if (!mode)
      return (
        <div className="flex flex-wrap gap-2">
          {canMove && (
            <button
              className="glass-control issue-button"
              type="button"
              onClick={() => setMode('move')}
            >
              {t('issues.move')}
            </button>
          )}
          <button
            className="glass-control issue-button"
            type="button"
            onClick={() => setMode('clone')}
          >
            {t('issues.clone')}
          </button>
        </div>
      );

    return (
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          const id = Number(project);
          if (
            !Number.isSafeInteger(id) ||
            id <= 0 ||
            (mode === 'move' && id === target.projectId)
          )
            return;
          void action.run(
            () => transferIssue(scope.connection, target, mode, id, withNotes),
            (issue) => {
              if (mode === 'move')
                nav.forget(target.projectId, target.issueIid);
              nav.open(issue.project_id, issue.iid, issue.title);
            },
          );
        }}
      >
        <label className="issue-field max-w-xs">
          {t('issues.destination')}
          <input
            required
            type="number"
            min="1"
            className="glass-input issue-input"
            value={project}
            onChange={(event) => setProject(event.target.value)}
          />
        </label>
        {mode === 'clone' && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={withNotes}
              onChange={(event) => setWithNotes(event.target.checked)}
            />
            {t('issues.cloneNotes')}
          </label>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            className="glass-primary issue-primary"
            disabled={
              action.pending ||
              !project ||
              (mode === 'move' && Number(project) === target.projectId)
            }
            type="submit"
          >
            {t(`issues.${mode}`)}
          </button>
          <button
            className="glass-control issue-button"
            disabled={action.pending}
            type="button"
            onClick={() => setMode(undefined)}
          >
            {t('common.cancel')}
          </button>
        </div>
        <IssueError error={action.error} />
      </form>
    );
  },
);
