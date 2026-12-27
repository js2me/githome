import { actionBound, observable } from '@xmob/core';
import type { GitLabDiscussionDC } from '@/shared/api/gitlab/data-contracts';
import type { IssueTarget } from '@/shared/api/gitlab/endpoints/issues/contracts';
import type { IssueScope } from '../../issue-scope';
import { IssueViewModel } from '../../issue-view-model';

interface Props {
  scope: IssueScope;
  target: IssueTarget;
  thread: GitLabDiscussionDC;
  projectPath?: string;
  viewerId?: number;
  showSystem: boolean;
  reload: () => void;
}

export class IssueDiscussionVM extends IssueViewModel<Props> {
  @observable accessor reply = false;
  @actionBound setReply(reply: boolean) {
    this.reply = reply;
  }
}
