import { actionBound, computed, observable, observableRef } from '@xmob/core';
import type {
  GitLabIssue,
  IssueFilters,
} from '@/shared/api/gitlab/endpoints/issues/contracts';
import {
  getIssueLabels,
  updateIssue,
} from '@/shared/api/gitlab/endpoints/issues/issues';
import type { IssueScope } from '../issue-scope';
import { IssueViewModel } from '../issue-view-model';
import { type IssueLane, issueLanePatch, progressLabel } from './issue-board';

interface Props {
  scope: IssueScope;
}

export class IssueListVM extends IssueViewModel<Props> {
  @observableRef accessor filters: IssueFilters = {
    state: 'all',
    order_by: 'created_at',
    sort: 'desc',
  };
  @observable accessor creating = false;
  @observable accessor revision = 0;
  @observableRef accessor dragging: {
    issue: GitLabIssue;
    lane: IssueLane;
  } | null = null;
  @observable accessor dropLane: IssueLane | null = null;
  readonly move = this.createAction();
  readonly labels = this.watch(
    () => [this.payload.scope.connection, this.payload.scope.projectId],
    (signal) =>
      getIssueLabels(
        this.payload.scope.connection,
        this.payload.scope.projectId,
        signal,
      ),
  );

  @computed get workflow() {
    return (
      this.labels.data?.some(
        ({ name, archived }) => name === progressLabel && !archived,
      ) ?? false
    );
  }

  @computed get lanes(): IssueLane[] {
    return this.workflow ? ['open', 'progress', 'closed'] : ['open', 'closed'];
  }

  @actionBound setCreating(creating: boolean) {
    this.creating = creating;
  }
  @actionBound setFilters(filters: IssueFilters) {
    this.filters = filters;
  }
  @actionBound startDrag(issue: GitLabIssue, lane: IssueLane) {
    this.dragging = { issue, lane };
  }
  @actionBound setDropLane(lane: IssueLane | null) {
    this.dropLane = lane;
  }
  @actionBound endDrag() {
    this.dragging = null;
    this.dropLane = null;
  }
  @actionBound refresh() {
    this.revision++;
  }
  @actionBound moveIssue(
    issue: GitLabIssue,
    current: IssueLane,
    next: IssueLane,
  ) {
    if (issue.user?.can_edit === false || this.move.pending) return;
    const patch = issueLanePatch(current, next, issue, this.workflow);
    if (!patch) return;
    const { connection, projectId } = this.payload.scope;
    void this.move.run(
      () => updateIssue(connection, { projectId, issueIid: issue.iid }, patch),
      this.refresh,
    );
  }
}
