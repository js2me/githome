import { actionBound, observable } from 'mobx';
import type { IssueScope } from '../../issue-scope';
import { IssueViewModel } from '../../issue-view-model';

interface Props {
  scope: IssueScope;
  label: string;
  initial?: string;
  allowThread?: boolean;
  save: (body: string, thread: boolean) => Promise<unknown>;
  onSaved: () => void;
  onCancel?: () => void;
}

export class IssueCommentFormVM extends IssueViewModel<Props> {
  @observable accessor body = this.payload.initial ?? '';
  @observable accessor thread = false;
  readonly action = this.createAction();
  @actionBound setBody(body: string) {
    this.body = body;
  }
  @actionBound setThread(thread: boolean) {
    this.thread = thread;
  }
}
