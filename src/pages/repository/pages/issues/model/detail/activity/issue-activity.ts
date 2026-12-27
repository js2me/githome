import { actionBound } from '@xmob/core';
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
  get discussionState() {
    const { scope, target } = this.payload;
    return scope.workspace.navigation.issues.discussionFor({
      connectionId: scope.connection.id,
      projectId: target.projectId,
      issueIid: target.issueIid,
    });
  }

  get showSystem() {
    return this.discussionState.showSystem;
  }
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
    this.discussionState.showSystem = showSystem;
  }
}
