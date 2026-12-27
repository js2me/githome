import { actionBound, observable } from '@xmob/core';
import type { IssueTarget } from '@/shared/api/gitlab/endpoints/issues/contracts';
import type { IssueScope } from '../issue-scope';
import { IssueViewModel } from '../issue-view-model';

interface Props {
  scope: IssueScope;
  target: IssueTarget;
  canMove: boolean;
}

export class IssueTransferFormVM extends IssueViewModel<Props> {
  @observable accessor mode: 'move' | 'clone' | undefined;
  @observable accessor project = '';
  @observable accessor withNotes = false;
  readonly action = this.createAction();
  @actionBound setMode(mode?: 'move' | 'clone') {
    this.mode = mode;
  }
  @actionBound setProject(project: string) {
    this.project = project;
  }
  @actionBound setWithNotes(withNotes: boolean) {
    this.withNotes = withNotes;
  }
}
