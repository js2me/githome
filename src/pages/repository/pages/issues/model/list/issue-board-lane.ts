import { actionBound } from 'mobx';
import { createRef } from 'yummies/mobx';
import type { GitLabProjectLabelDC } from '@/shared/api/gitlab';
import type {
  GitLabIssue,
  IssueFilters,
} from '@/shared/api/gitlab/endpoints/issues/contracts';
import { listIssues } from '@/shared/api/gitlab/endpoints/issues/issues';
import type { IssueResource } from '../issue-resource';
import type { IssueScope } from '../issue-scope';
import { IssueViewModel } from '../issue-view-model';
import { type IssueLane, issueLaneFilters } from './issue-board';
import type { IssueListVM } from './issue-list';

interface Props {
  scope: IssueScope;
  lane: IssueLane;
  filters: IssueFilters;
  workflow: boolean;
  board: IssueListVM;
  labels: ReadonlyMap<string, GitLabProjectLabelDC>;
}

interface LaneIssues {
  issues: GitLabIssue[];
  nextPage?: number;
  total?: number;
}

export class IssueBoardLaneVM extends IssueViewModel<Props> {
  readonly scrollRoot = createRef<HTMLUListElement>();

  readonly result: IssueResource<LaneIssues> = this.watch(
    () => [
      this.payload.scope.connection,
      this.payload.scope.projectId,
      this.payload.filters,
      this.payload.workflow,
    ],
    (signal) => this.fetchPage(signal),
  );

  private async fetchPage(signal: AbortSignal): Promise<LaneIssues> {
    const { scope, lane, filters, workflow } = this.payload;
    const previous = this.result.data;
    const page = previous?.nextPage ?? 1;
    const batch = await listIssues(
      scope.connection,
      scope.projectId,
      issueLaneFilters(filters, lane, workflow),
      page,
      signal,
    );
    const issues = new Map(previous?.issues.map((issue) => [issue.id, issue]));
    const previousCount = issues.size;
    for (const issue of batch.issues) issues.set(issue.id, issue);
    return {
      issues: [...issues.values()],
      nextPage:
        batch.hasNext && issues.size > previousCount ? page + 1 : undefined,
      total: batch.total ?? previous?.total,
    };
  }

  @actionBound loadMore() {
    if (this.result.loading || this.result.error || !this.result.data?.nextPage)
      return;
    this.result.reload();
  }
}
