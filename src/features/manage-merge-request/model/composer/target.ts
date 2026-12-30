import { actionBound, observable, observableRef } from '@xmob/core';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';
import type { MergeRequestFields } from '@/shared/api/gitlab/endpoints/merge-requests/management/actions';
import { type Choice, memberChoices } from '../picker';
import { TargetRouting } from './routing';

function selections(request?: GitLabMergeRequestDC) {
  const milestone = request?.milestone;
  return {
    reviewers: memberChoices(request?.reviewers ?? []),
    assignees: memberChoices(request?.assignees ?? []),
    labels: request?.labels?.map((name) => ({ id: name, name })) ?? [],
    milestone: milestone
      ? [{ id: String(milestone.id), name: milestone.title }]
      : [],
  };
}

type Selection = Record<keyof ReturnType<typeof selections>, Choice[]>;

// An upstream MR and a same-project MR can use different member lists, labels
// and milestones. Keep both drafts in the dialog, submit only the active one.
export class TargetDraft {
  readonly initial: Selection;
  readonly routing = new TargetRouting();
  @observableRef accessor selected: Selection;
  @observable accessor branch: string | undefined;
  @observable accessor collaboration: boolean;

  constructor(request?: GitLabMergeRequestDC, initialTarget?: string) {
    this.selected = this.initial = selections(request);
    this.branch = request?.target_branch ?? initialTarget;
    this.collaboration = !!request?.allow_collaboration;
  }

  @actionBound chooseBranch(name?: string) {
    this.branch = name;
  }

  @actionBound select(field: keyof Selection, choices: Choice[]) {
    this.selected = { ...this.selected, [field]: choices };
  }

  get changes(): MergeRequestFields {
    const fields: MergeRequestFields = {};
    const changed = (field: keyof Selection) => {
      const ids = new Set(this.initial[field].map((item) => item.id));
      const values = this.selected[field];
      return (
        values.length !== ids.size || values.some((item) => !ids.has(item.id))
      );
    };
    if (changed('reviewers'))
      fields.reviewer_ids = this.selected.reviewers.map((item) =>
        Number(item.id),
      );
    if (changed('assignees'))
      fields.assignee_ids = this.selected.assignees.map((item) =>
        Number(item.id),
      );
    if (changed('labels'))
      fields.labels = this.selected.labels.map((item) => item.name).join(',');
    if (changed('milestone'))
      fields.milestone_id = Number(this.selected.milestone[0]?.id ?? 0);
    return fields;
  }
}
