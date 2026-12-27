import { actionBound, observable, observableRef } from '@xmob/core';
import type {
  GitLabIssue,
  IssueFields,
  IssueType,
} from '@/shared/api/gitlab/endpoints/issues/contracts';
import type { IssueScope } from '../issue-scope';
import { IssueViewModel } from '../issue-view-model';

interface Props {
  scope: IssueScope;
  issue?: GitLabIssue;
  onSave: (fields: IssueFields & { title: string }) => Promise<GitLabIssue>;
  onSaved: (issue: GitLabIssue) => void;
  onCancel: () => void;
}

export class IssueFormVM extends IssueViewModel<Props> {
  @observable accessor title = this.payload.issue?.title ?? '';
  @observable accessor description = this.payload.issue?.description ?? '';
  @observable accessor confidential = this.payload.issue?.confidential ?? false;
  @observable accessor type: IssueType =
    this.payload.issue?.issue_type ?? 'issue';
  @observable accessor dueDate = this.payload.issue?.due_date ?? '';
  @observable accessor weight = this.payload.issue?.weight?.toString() ?? '';
  @observableRef accessor fields: IssueFields = {};
  readonly action = this.createAction();
  @actionBound setTitle(title: string) {
    this.title = title;
  }
  @actionBound setDescription(description: string) {
    this.description = description;
  }
  @actionBound setConfidential(confidential: boolean) {
    this.confidential = confidential;
  }
  @actionBound setType(type: IssueType) {
    this.type = type;
  }
  @actionBound setDueDate(dueDate: string) {
    this.dueDate = dueDate;
  }
  @actionBound setWeight(weight: string) {
    this.weight = weight;
  }
  @actionBound patchMetadata(patch: IssueFields) {
    this.fields = { ...this.fields, ...patch };
  }
}
