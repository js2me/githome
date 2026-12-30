import { actionBound } from '@xmob/core';
import type {
  Label,
  LabelChange,
} from '@/shared/api/gitlab/endpoints/projects/labels/contracts';
import {
  labelError,
  readLabels,
} from '@/shared/api/gitlab/endpoints/projects/labels/read';
import {
  canPromote,
  canSubscribe,
} from '@/shared/api/gitlab/endpoints/projects/labels/request';
import { saveLabel } from '@/shared/api/gitlab/endpoints/projects/labels/write';

import type { MessageKey } from '@/shared/lib/i18n';
import { PlanningVM } from '../../model/planning/list';
import { LabelDraft } from './draft';
import { type Filter, filters, searchLabels } from './list';

export class LabelsVM extends PlanningVM<
  Label,
  LabelDraft,
  Filter,
  LabelChange
> {
  protected readonly kind = 'labels';
  protected readonly read = readLabels;
  protected readonly save = saveLabel;
  protected readonly problem = labelError;
  protected readonly filters = filters;
  protected list = searchLabels;
  protected titleOf(item: Label) {
    return item.name;
  }
  get destructive() {
    return !!this.review;
  }
  get title(): MessageKey {
    if (this.review)
      return this.review.type === 'delete'
        ? 'resourceLabels.remove'
        : 'resourceLabels.promote';
    if (this.draft)
      return this.draft.initial ? 'resourceLabels.edit' : 'resourceLabels.add';
    return 'resourceLabels.title';
  }
  get duplicate() {
    const draft = this.draft;
    return (
      !!draft &&
      this.report?.items.some(
        (item) =>
          item.own && item.id !== draft.initial?.id && item.name === draft.name,
      )
    );
  }
  get canSubmit() {
    if (!this.writable) return false;
    if (this.review) return this.review.item.name === this.confirmation;
    return !!this.draft?.ready && !this.duplicate;
  }
  promotable(item: Label) {
    return this.report && canPromote(this.scope, this.report, item);
  }
  subscribable(item: Label) {
    return canSubscribe(this.scope, item);
  }
  @actionBound start(item?: Label) {
    if (
      !this.main ||
      !this.writable ||
      (item ? !this.editable(item) : !this.report?.access.create)
    )
      return;
    this.draft = new LabelDraft(item);
    this.feedback = false;
    this.error = undefined;
  }
  @actionBound confirm(item: Label, type: 'delete' | 'promote') {
    if (
      !this.main ||
      !this.writable ||
      !this.editable(item) ||
      item.locked ||
      (type === 'promote' && !this.promotable(item))
    )
      return;
    this.review = { type, item };
    this.confirmation = '';
    this.feedback = false;
    this.error = undefined;
  }
  @actionBound subscribe(item: Label) {
    if (
      !this.main ||
      !this.writable ||
      !this.report?.items.includes(item) ||
      !this.subscribable(item)
    )
      return;
    return this.write({
      type: 'subscribe',
      id: item.id,
      value: !item.subscribed,
    });
  }
  @actionBound submit() {
    if (!this.canSubmit) return;
    if (this.review)
      return this.write({
        type: this.review.type,
        id: this.review.item.id,
        confirmation: this.confirmation,
      });
    if (this.draft)
      return this.write({
        type: 'save',
        id: this.draft.initial?.id,
        fields: this.draft.fields,
      });
  }

  protected afterSave(change: LabelChange) {
    if (change.type === 'save') {
      const { name, archived } = change.fields;
      if (!this.visible.some((item) => item.own && item.name === name))
        this.search(name, archived ? 'archived' : 'active');
    } else if (change.type === 'promote')
      this.search(change.confirmation, 'inherited');
    if (change.type !== 'subscribe') this.expanded = undefined;
  }
}
