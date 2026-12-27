import { actionBound, observable, reaction } from '@xmob/core';
import { getIssueViewer } from '@/shared/api/gitlab/endpoints/issues/activity';
import { getIssue } from '@/shared/api/gitlab/endpoints/issues/issues';
import type { IssueScope } from '../issue-scope';
import { IssueViewModel } from '../issue-view-model';

interface Props {
  scope: IssueScope;
  iid: number;
}

export class IssueDetailVM extends IssueViewModel<Props> {
  @observable accessor editing = false;
  readonly target = {
    projectId: this.payload.scope.projectId,
    issueIid: this.payload.iid,
  };
  readonly resource = this.watch(
    () => [this.payload.scope.connection],
    (signal) => getIssue(this.payload.scope.connection, this.target, signal),
  );
  readonly viewer = this.watch(
    () => [this.payload.scope.connection],
    (signal) => getIssueViewer(this.payload.scope.connection, signal),
  );
  protected override willMount() {
    super.willMount();
    reaction(
      () => this.resource.data?.title,
      (title) => {
        const { connection, workspace } = this.payload.scope;
        if (title)
          workspace.navigation.issues.updateTitle(
            { ...this.target, connectionId: connection.id },
            title,
          );
      },
      { signal: this.unmountSignal },
    );
  }
  @actionBound setEditing(editing: boolean) {
    this.editing = editing;
  }
}
