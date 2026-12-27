import { actionBound, observable } from '@xmob/core';
import type { IssueScope } from '../issue-scope';
import { IssueViewModel } from '../issue-view-model';

interface Props {
  scope: IssueScope;
  value: string;
  onChange: (value: string) => void;
  label: string;
  pending?: boolean;
  id?: string;
}

export class IssueMarkdownEditorVM extends IssueViewModel<Props> {
  @observable accessor preview = false;
  @actionBound setPreview(preview: boolean) {
    this.preview = preview;
  }
}
