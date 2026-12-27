import { actionBound, observable } from '@xmob/core';
import { getIssueLinks } from '@/shared/api/gitlab/endpoints/issues/activity';
import type {
  IssueLinkType,
  IssueTarget,
} from '@/shared/api/gitlab/endpoints/issues/contracts';
import type { IssueScope } from '../../issue-scope';
import { IssueViewModel } from '../../issue-view-model';

interface Props {
  scope: IssueScope;
  target: IssueTarget;
}

export class IssueLinksVM extends IssueViewModel<Props> {
  @observable accessor adding = false;
  @observable accessor reference = '';
  @observable accessor type: IssueLinkType = 'relates_to';
  readonly links = this.watch(
    () => [this.payload.scope.connection, this.payload.target],
    (signal) =>
      getIssueLinks(this.payload.scope.connection, this.payload.target, signal),
  );
  readonly action = this.createAction();
  @actionBound setAdding(adding: boolean) {
    this.adding = adding;
  }
  @actionBound setReference(reference: string) {
    this.reference = reference;
  }
  @actionBound setType(type: IssueLinkType) {
    this.type = type;
  }
}
