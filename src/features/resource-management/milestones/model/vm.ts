import { actionBound } from '@xmob/core';
import type {
  Milestone,
  MilestoneAction,
  MilestoneChange,
} from '@/shared/api/gitlab/endpoints/projects/milestones/contracts';
import {
  milestoneError,
  readMilestones,
} from '@/shared/api/gitlab/endpoints/projects/milestones/read';
import { canPromote } from '@/shared/api/gitlab/endpoints/projects/milestones/request';
import { saveMilestone } from '@/shared/api/gitlab/endpoints/projects/milestones/write';
import type { MessageKey } from '@/shared/lib/i18n';
import { PlanningVM } from '../../model/planning/list';
import { MilestoneDraft } from './draft';
import { type Filter, filters, searchMilestones } from './list';

export class MilestonesVM extends PlanningVM<
  Milestone,
  MilestoneDraft,
  Filter,
  MilestoneChange
> {
  protected readonly kind = 'milestones';
  protected readonly read = readMilestones;
  protected readonly save = saveMilestone;
  protected readonly problem = milestoneError;
  protected readonly filters = filters;
  protected list = searchMilestones;
  protected titleOf(item: Milestone) {
    return item.title;
  }
  get title(): MessageKey {
    if (this.review)
      return this.review.type === 'delete'
        ? 'milestones.remove'
        : `milestones.${this.review.type}`;
    if (this.draft)
      return this.draft.initial ? 'milestones.edit' : 'milestones.add';
    return 'milestones.title';
  }
  get destructive() {
    return this.review?.type === 'delete' || this.review?.type === 'promote';
  }
  get duplicate() {
    const draft = this.draft;
    return (
      !!draft &&
      this.report?.items.some(
        (row) => row.id !== draft.initial?.id && row.title === draft.title,
      )
    );
  }
  get canSubmit() {
    if (!this.writable) return false;
    if (this.review)
      return !this.destructive || this.review.item.title === this.confirmation;
    return !!this.draft?.ready && !this.duplicate;
  }
  promotable(item: Milestone) {
    return this.report && canPromote(this.scope, this.report, item);
  }
  @actionBound start(item?: Milestone) {
    if (
      !this.main ||
      !this.writable ||
      (item ? !this.editable(item) : !this.report?.access.create)
    )
      return;
    this.draft = new MilestoneDraft(item);
    this.feedback = false;
    this.error = undefined;
  }
  @actionBound confirm(item: Milestone, type: MilestoneAction) {
    if (
      !this.main ||
      !this.writable ||
      !this.editable(item) ||
      (type === 'promote' && !this.promotable(item))
    )
      return;
    if (
      (type === 'close' && item.state !== 'active') ||
      (type === 'activate' && item.state !== 'closed')
    )
      return;
    this.review = { item, type };
    this.confirmation = '';
    this.feedback = false;
    this.error = undefined;
  }
  @actionBound submit() {
    if (!this.canSubmit) return;
    if (this.review)
      return this.write({
        type: this.review.type,
        id: this.review.item.id,
        confirmation: this.destructive
          ? this.confirmation
          : this.review.item.title,
      });
    if (this.draft)
      return this.write({
        type: 'save',
        id: this.draft.initial?.id,
        fields: this.draft.fields,
      });
  }
  protected afterSave(change: MilestoneChange) {
    const name =
      change.type === 'save' ? change.fields.title : change.confirmation;
    const saved =
      change.type !== 'delete' &&
      this.report?.items.find(
        (item) =>
          item.title === name &&
          (change.type === 'promote' ? !item.own : item.own),
      );
    if (saved && !this.visible.includes(saved))
      this.search(name, change.type === 'promote' ? 'inherited' : saved.state);
    this.expanded = saved ? saved.id : undefined;
  }
}
