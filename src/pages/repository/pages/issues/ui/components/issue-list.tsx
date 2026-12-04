import { withPropsViewModel } from 'mobx-view-model-react';
import { createIssue } from '@/shared/api/gitlab/endpoints/issues/issues';
import { t } from '@/shared/lib/i18n';
import { IssueListVM } from '../../model/list/issue-list';
import { IssueBoardLane } from './board/issue-board-lane';
import { IssueForm } from './form/issue-form';
import { IssueError } from './issue-error';
import { IssueListFilters } from './issue-list-filters';

export const IssueList = withPropsViewModel(IssueListVM, ({ model, scope }) => {
  const { connection, projectId, workspace } = scope;
  const {
    creating,
    setCreating,
    filters,
    setFilters,
    lanes,
    workflow,
    revision,
    labels,
    move,
  } = model;
  const labelMap = new Map(labels.data?.map((label) => [label.name, label]));
  return (
    <section className="issue-board-page" aria-label={t('issues.title')}>
      <IssueListFilters
        filters={filters}
        onChange={setFilters}
        onCreate={creating ? undefined : () => setCreating(true)}
      />
      {creating && (
        <div className="max-w-5xl">
          <IssueForm
            scope={scope}
            onSave={(fields) => createIssue(connection, projectId, fields)}
            onSaved={(issue) =>
              workspace.navigation.issues.open(
                projectId,
                issue.iid,
                issue.title,
              )
            }
            onCancel={() => setCreating(false)}
          />
        </div>
      )}
      <IssueError error={move.error} />
      <div className="issue-board-scroll">
        <div className="issue-board-grid" data-columns={lanes.length}>
          {lanes.map((lane) => (
            <IssueBoardLane
              key={`${lane}/${revision}/${JSON.stringify(filters)}`}
              lane={lane}
              board={model}
              scope={scope}
              filters={filters}
              workflow={workflow}
              labels={labelMap}
            />
          ))}
        </div>
      </div>
    </section>
  );
});
