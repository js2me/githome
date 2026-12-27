import { actionBound, observable } from '@xmob/core';
import type { GitLabNoteDC } from '@/shared/api/gitlab/data-contracts';
import type { IssueTarget } from '@/shared/api/gitlab/endpoints/issues/contracts';
import type { IssueScope } from '../../issue-scope';
import { IssueViewModel } from '../../issue-view-model';

interface Props {
  scope: IssueScope;
  target: IssueTarget;
  threadId?: string;
  note: GitLabNoteDC;
  projectPath?: string;
  viewerId?: number;
  reload: () => void;
}

export class IssueCommentVM extends IssueViewModel<Props> {
  @observable accessor editing = false;
  readonly action = this.createAction();
  @actionBound setEditing(editing: boolean) {
    this.editing = editing;
  }
}
