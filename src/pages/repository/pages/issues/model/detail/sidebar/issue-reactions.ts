import { actionBound, observable } from '@xmob/core';
import { getIssueAwards } from '@/shared/api/gitlab/endpoints/issues/activity';
import type { IssueTarget } from '@/shared/api/gitlab/endpoints/issues/contracts';
import type { IssueScope } from '../../issue-scope';
import { IssueViewModel } from '../../issue-view-model';

interface Props {
  scope: IssueScope;
  target: IssueTarget;
  viewerId?: number;
}

export class IssueReactionsVM extends IssueViewModel<Props> {
  @observable accessor emoji = '';
  readonly awards = this.watch(
    () => [this.payload.scope.connection, this.payload.target],
    (signal) =>
      getIssueAwards(
        this.payload.scope.connection,
        this.payload.target,
        signal,
      ),
  );
  readonly action = this.createAction();
  @actionBound setEmoji(emoji: string) {
    this.emoji = emoji;
  }
}
