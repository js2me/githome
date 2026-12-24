import { withPropsViewModel } from 'mobx-view-model-solid';
import { createMemo } from 'solid-js';
import { createIssue } from '@/shared/api/gitlab/endpoints/issues/issues';
import { t } from '@/shared/lib/i18n';
import { IssueListVM } from '../../model/list/issue-list';
import { IssueBoardLane } from './board/issue-board-lane';
import { IssueForm } from './form/issue-form';
import { IssueError } from './issue-error';
import { IssueListFilters } from './issue-list-filters';
export const IssueList = withPropsViewModel(IssueListVM, (props) => {
  const model = props.model;
  const labelMap = createMemo(
    () => new Map(model.labels.data?.map((label) => [label.name, label])),
  );
  return (
    <section class="issue-board-page" aria-label={t('issues.title')}>
      <IssueListFilters
        filters={model.filters}
        onChange={model.setFilters}
        onCreate={model.creating ? undefined : () => model.setCreating(true)}
      />
      {model.creating && (
        <div class="max-w-5xl">
          <IssueForm
            scope={props.scope}
            onSave={(fields) =>
              createIssue(props.scope.connection, props.scope.projectId, fields)
            }
            onSaved={(issue) =>
              props.scope.workspace.navigation.issues.open(
                props.scope.projectId,
                issue.iid,
                issue.title,
              )
            }
            onCancel={() => model.setCreating(false)}
          />
        </div>
      )}
      <IssueError error={model.move.error} />
      <div class="issue-board-scroll">
        <div class="issue-board-grid" data-columns={model.lanes.length}>
          {model.lanes.map((lane) => (
            <IssueBoardLane
              lane={lane}
              board={model}
              scope={props.scope}
              filters={model.filters}
              workflow={model.workflow}
              labels={labelMap()}
            />
          ))}
        </div>
      </div>
    </section>
  );
});
