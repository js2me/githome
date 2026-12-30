import { actionBound, observable } from '@xmob/core';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';

export const editorText = (value: string) => value.replace(/\r\n?/g, '\n');

export class DescriptionDraft {
  @observable accessor initial: string;
  @observable accessor text: string;
  @observable accessor untouched: boolean;
  @observable accessor templateId: string | undefined;

  constructor(request?: GitLabMergeRequestDC) {
    this.text = this.initial = editorText(request?.description ?? '');
    this.untouched = !request;
  }

  @actionBound prefill(value: string, templateId?: string) {
    if (!this.untouched) return;
    this.initial = this.text = editorText(value);
    this.templateId = templateId;
  }

  @actionBound edit(value: string) {
    this.untouched = false;
    this.text = editorText(value);
  }

  @actionBound apply(value: string, templateId?: string) {
    this.edit(value);
    this.templateId = templateId;
  }
}
