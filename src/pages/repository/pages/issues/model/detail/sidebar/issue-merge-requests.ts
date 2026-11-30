import { getIssueRelatedMergeRequests } from '@/shared/api/gitlab/endpoints/issues/activity';
import type { IssueTarget } from '@/shared/api/gitlab/endpoints/issues/contracts';
import type { IssueScope } from '../../issue-scope';
import { IssueViewModel } from '../../issue-view-model';

interface Props {
  scope: IssueScope;
  target: IssueTarget;
}

export class IssueMergeRequestsVM extends IssueViewModel<Props> {
  readonly related = this.requests('related_merge_requests');
  readonly closing = this.requests('closed_by');
  private requests(kind: 'related_merge_requests' | 'closed_by') {
    return this.watch(
      () => [this.payload.scope.connection, this.payload.target],
      (signal) =>
        getIssueRelatedMergeRequests(
          this.payload.scope.connection,
          this.payload.target,
          kind,
          signal,
        ),
    );
  }
}
