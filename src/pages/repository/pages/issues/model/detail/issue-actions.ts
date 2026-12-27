import { actionBound, observable } from '@xmob/core';
import type {
  GitLabIssue,
  IssueTarget,
} from '@/shared/api/gitlab/endpoints/issues/contracts';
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
  readonly action = this.createAction();
  @actionBound setTodoAdded(todoAdded: boolean) {
    this.todoAdded = todoAdded;
  }
}
