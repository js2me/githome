import { actionBound, observable } from '@xmob/core';
import type {
  GitLabIssue,
  IssueTarget,
} from '@/shared/api/gitlab/endpoints/issues/contracts';
import { repositoryAccess } from '@/shared/api/gitlab/endpoints/repository/commits/access';
import type { IssueScope } from '../issue-scope';
import { IssueViewModel } from '../issue-view-model';

interface Props {
  scope: IssueScope;
  target: IssueTarget;
  issue: GitLabIssue;
  onEdit: () => void;
  editing: boolean;
  reload: () => void;
}

export class IssueActionsVM extends IssueViewModel<Props> {
  @observable accessor todoAdded = false;
  @observable accessor branching = false;
  get branchProject() {
    const { scope, issue } = this.payload;
    const project = scope.workspace.stores.repository.project;
    return project?.id === scope.projectId &&
      issue.project_id === scope.projectId &&
      issue.state === 'opened' &&
      repositoryAccess(project, []).write
      ? project
      : undefined;
  }
  @actionBound setBranching(value: boolean) {
    this.branching = value;
  }
  readonly action = this.createAction();
  @actionBound setTodoAdded(todoAdded: boolean) {
    this.todoAdded = todoAdded;
  }
}
