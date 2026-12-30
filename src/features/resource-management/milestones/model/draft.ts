import { actionBound, observable } from '@xmob/core';
import type {
  Milestone,
  MilestoneFields,
} from '@/shared/api/gitlab/endpoints/projects/milestones/contracts';
import {
  validDates,
  validTitle,
} from '@/shared/api/gitlab/endpoints/projects/milestones/normalize';

export class MilestoneDraft {
  @observable accessor title: string;
  @observable accessor description: string;
  @observable accessor start: string;
  @observable accessor due: string;
  @observable accessor incompleteStart = false;
  @observable accessor incompleteDue = false;
  constructor(readonly initial?: Milestone) {
    this.title = initial?.title ?? '';
    this.description = initial?.description ?? '';
    this.start = initial?.start ?? '';
    this.due = initial?.due ?? '';
  }
  @actionBound change(
    field: keyof MilestoneFields,
    value: string,
    incomplete = false,
  ) {
    this[field] = value;
    if (field === 'start') this.incompleteStart = incomplete;
    if (field === 'due') this.incompleteDue = incomplete;
  }
  @actionBound clearDates() {
    this.start = this.due = '';
    this.incompleteStart = this.incompleteDue = false;
  }
  get datesValid() {
    return !this.incompleteStart && !this.incompleteDue && validDates(this);
  }
  get ready() {
    return this.dirty && validTitle(this.title) && this.datesValid;
  }
  get dirty() {
    const item = this.initial;
    return (
      this.incompleteStart ||
      this.incompleteDue ||
      this.title !== (item?.title ?? '') ||
      this.description !== (item?.description ?? '') ||
      this.start !== (item?.start ?? '') ||
      this.due !== (item?.due ?? '')
    );
  }
  get fields(): MilestoneFields {
    const { title, description, start, due } = this;
    return { title, description, start, due };
  }
}
