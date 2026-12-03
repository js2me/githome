import { LayoutColumns, Plus } from '@gravity-ui/icons';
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
    <section className="issue-board-page">
      <header className="issue-board-header">
        <div className="flex items-center gap-3">
          <span className="issue-board-badge">
            <LayoutColumns className="size-5" aria-hidden />
          </span>
          <div>
            <h1 className="font-semibold text-xl">{t('issues.title')}</h1>
            <p className="text-fg-muted text-xs">{t('issues.board.caption')}</p>
          </div>
        </div>
        {!creating && (
          <button
            type="button"
            className="glass-primary issue-primary gap-1.5"
            onClick={() => setCreating(true)}
          >
            <Plus className="size-4" aria-hidden />
            {t('issues.create')}
          </button>
        )}
      </header>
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
      <IssueListFilters filters={filters} onChange={setFilters} />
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
