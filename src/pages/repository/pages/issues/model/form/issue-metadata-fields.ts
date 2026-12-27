import { actionBound, observable, observableRef } from '@xmob/core';
import type {
  GitLabIssue,
  IssueFields,
} from '@/shared/api/gitlab/endpoints/issues/contracts';
import {
  getIssueAssignees,
  getIssueLabels,
  getIssueMilestones,
} from '@/shared/api/gitlab/endpoints/issues/issues';
import type { IssueScope } from '../issue-scope';
import { IssueViewModel } from '../issue-view-model';

interface Props {
  scope: IssueScope;
  issue?: GitLabIssue;
  onChange: (fields: IssueFields) => void;
}

export class IssueMetadataFieldsVM extends IssueViewModel<Props> {
  @observableRef accessor selectedUsers =
    this.payload.issue?.assignees.map(({ id }) => id) ?? [];
  @observableRef accessor selectedLabels = this.payload.issue?.labels ?? [];
  @observable accessor milestone = this.payload.issue?.milestone?.id ?? 0;
  readonly users = this.lookup(getIssueAssignees);
  readonly labels = this.lookup(getIssueLabels);
  readonly milestones = this.lookup(getIssueMilestones);
  private lookup<T>(
    load: (
      connection: IssueScope['connection'],
      projectId: number,
      signal: AbortSignal,
    ) => Promise<T>,
  ) {
    return this.watch(
      () => [this.payload.scope.connection, this.payload.scope.projectId],
      (signal) =>
        load(
          this.payload.scope.connection,
          this.payload.scope.projectId,
          signal,
        ),
    );
  }
  @actionBound setSelectedUsers(users: number[]) {
    this.selectedUsers = users;
  }
  @actionBound setSelectedLabels(labels: string[]) {
    this.selectedLabels = labels;
  }
  @actionBound setMilestone(milestone: number) {
    this.milestone = milestone;
  }
}
