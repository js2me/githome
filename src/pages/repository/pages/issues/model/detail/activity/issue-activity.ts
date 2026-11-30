import { actionBound, observable } from 'mobx';
import { getIssueDiscussions } from '@/shared/api/gitlab/endpoints/issues/activity';
import type { IssueTarget } from '@/shared/api/gitlab/endpoints/issues/contracts';
import type { IssueScope } from '../../issue-scope';
import { IssueViewModel } from '../../issue-view-model';

interface Props {
  scope: IssueScope;
  target: IssueTarget;
  projectPath?: string;
  reloadIssue: () => void;
  viewerId?: number;
}

export class IssueActivityVM extends IssueViewModel<Props> {
  @observable accessor showSystem = true;
  readonly discussions = this.watch(
    () => [this.payload.scope.connection, this.payload.target],
    (signal) =>
      getIssueDiscussions(
        this.payload.scope.connection,
        this.payload.target,
        signal,
      ),
  );
  @actionBound setShowSystem(showSystem: boolean) {
    this.showSystem = showSystem;
  }
}
