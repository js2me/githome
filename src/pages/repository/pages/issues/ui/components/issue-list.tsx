import { withPropsViewModel } from 'mobx-view-model-solid';
import { createIssue } from '@/shared/api/gitlab/endpoints/issues/issues';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { IssueListVM } from '../../model/list/issue-list';
import { IssueBoardLane } from './board/issue-board-lane';
import { IssueForm } from './form/issue-form';
import { IssueError } from './issue-error';
import { IssueListFilters } from './issue-list-filters';
export const IssueList = withPropsViewModel(IssueListVM, (_props) => {
  const model = _props.model;
  const labelMap = derived(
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
            scope={_props.scope}
            onSave={(fields) =>
              createIssue(
                _props.scope.connection,
                _props.scope.projectId,
                fields,
              )
            }
            onSaved={(issue) =>
              _props.scope.workspace.navigation.issues.open(
                _props.scope.projectId,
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
              scope={_props.scope}
              filters={model.filters}
              workflow={model.workflow}
              labels={labelMap.value}
            />
          ))}
        </div>
      </div>
    </section>
  );
});
