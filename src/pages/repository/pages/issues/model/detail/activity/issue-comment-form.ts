import { actionBound, observable } from '@xmob/core';
import type { IssueScope } from '../../issue-scope';
import { IssueViewModel } from '../../issue-view-model';

interface Props {
  scope: IssueScope;
  label: string;
  initial?: string;
  draft?: { body: string; thread: boolean };
  allowThread?: boolean;
  save: (body: string, thread: boolean) => Promise<unknown>;
  onSaved: () => void;
  onCancel?: () => void;
}

export class IssueCommentFormVM extends IssueViewModel<Props> {
  private readonly draft =
    this.payload.draft ??
    observable({
      body: this.payload.initial ?? '',
      thread: false,
    });

  get body() {
    return this.draft.body;
  }

  get thread() {
    return this.draft.thread;
  }
  readonly action = this.createAction();
  @actionBound setBody(body: string) {
    this.draft.body = body;
  }
  @actionBound setThread(thread: boolean) {
    this.draft.thread = thread;
  }
}
