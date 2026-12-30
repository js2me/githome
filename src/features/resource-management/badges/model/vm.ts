import { actionBound } from '@xmob/core';
import type {
  Badge,
  BadgeChange,
} from '@/shared/api/gitlab/endpoints/projects/badges/contracts';
import {
  badgeError,
  readBadges,
} from '@/shared/api/gitlab/endpoints/projects/badges/read';
import { saveBadge } from '@/shared/api/gitlab/endpoints/projects/badges/write';
import type { MessageKey } from '@/shared/lib/i18n';
import { PlanningVM } from '../../model/planning/list';
import { BadgeDraft } from './draft';
import { type Filter, filters, searchBadges } from './list';

export class BadgesVM extends PlanningVM<
  Badge,
  BadgeDraft,
  Filter,
  BadgeChange
> {
  protected readonly kind = 'badges';
  protected readonly read = readBadges;
  protected readonly save = saveBadge;
  protected readonly problem = badgeError;
  protected readonly filters = filters;
  protected list = searchBadges;
  protected titleOf(item: Badge) {
    return item.name;
  }
  get title(): MessageKey {
    if (this.review) return 'badges.remove';
    if (this.draft) return this.draft.initial ? 'badges.edit' : 'badges.add';
    return 'badges.title';
  }
  get destructive() {
    return !!this.review;
  }
  get canSubmit() {
    if (!this.writable) return false;
    if (this.review)
      return (
        this.confirmation ===
        (this.review.item.name || `#${this.review.item.id}`)
      );
    return !!(this.draft?.valid && this.draft.dirty && this.draft.confirmed);
  }
  override editable(item: Badge) {
    return !!item.fields && super.editable(item);
  }
  @actionBound start(item?: Badge, remove = false) {
    if (
      !this.main ||
      !this.writable ||
      (item ? !this.editable(item) : !this.report?.access.create)
    )
      return;
    if (item && remove) this.review = { type: 'delete', item };
    else this.draft = new BadgeDraft(item);
    this.feedback = false;
    this.error = undefined;
  }
  @actionBound submit() {
    if (!this.canSubmit) return;
    if (this.review)
      return this.write({
        type: 'delete',
        id: this.review.item.id,
        confirmation: this.confirmation,
      });
    if (this.draft)
      return this.write({
        type: 'save',
        id: this.draft.initial?.id,
        fields: this.draft.fields,
        confirmed: this.draft.confirmed,
      });
  }
  protected afterSave(change: BadgeChange) {
    if (change.type === 'save') this.search(change.fields.name, 'own');
    this.expanded = change.type === 'save' ? change.id : undefined;
  }
}
