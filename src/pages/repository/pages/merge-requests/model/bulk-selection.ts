import { actionBound, computed, observable } from '@xmob/core';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';
import type { MergeRequestsPageVM } from './vm';

export class MrBulkSelection {
  @observable accessor active = false;
  @observable accessor editing = false;
  private readonly selected = observable.map<number, GitLabMergeRequestDC>();

  constructor(private readonly page: MergeRequestsPageVM) {}

  @computed get available() {
    const connection = this.page.globals.stores.settings.activeConnection;
    return (
      this.page.canCreate &&
      !!connection &&
      (!connection.provider || connection.provider === 'gitlab')
    );
  }

  @computed get visible() {
    if (!this.active || !this.page.mrList?.showList) return [];
    return this.page.mrList.pages.flatMap((page) => page.items);
  }
  @computed get visibleIds() {
    return new Set(this.visible.map((row) => row.id));
  }
  @computed get rows() {
    return [...this.selected.values()];
  }
  @computed get hiddenCount() {
    return this.rows.filter((row) => !this.visibleIds.has(row.id)).length;
  }

  checked(id: number) {
    return this.selected.has(id);
  }
  @actionBound toggle(item: GitLabMergeRequestDC) {
    if (!this.active || this.editing || !this.available) return;
    if (!this.selected.delete(item.id)) this.selected.set(item.id, { ...item });
  }
  @actionBound selectVisible() {
    if (!this.active || this.editing || !this.available) return;
    for (const row of this.visible)
      if (!this.checked(row.id)) this.selected.set(row.id, { ...row });
  }
  @actionBound remove(id: number) {
    this.selected.delete(id);
    if (!this.selected.size) this.editing = false;
  }
  @actionBound clear() {
    this.selected.clear();
    this.editing = false;
  }
  @actionBound toggleMode() {
    this.clear();
    this.active = !this.active && this.available;
  }
  @actionBound open() {
    if (this.active && this.selected.size && this.available)
      this.editing = true;
  }
  @actionBound close(applied = false) {
    this.editing = false;
    if (applied) this.reset();
  }
  @actionBound reset() {
    this.clear();
    this.active = false;
  }
}
