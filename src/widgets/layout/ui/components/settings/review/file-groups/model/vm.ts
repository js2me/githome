import { actionBound, computed, observable } from 'mobx';
import type { CustomFileCategory } from '@/shared/lib/file-tree/change-file-category';
import {
  type FileGroup,
  isValidGroupPattern,
  reviewFileGroups,
} from '@/shared/lib/file-tree/grouping/preferences';
import { VM } from '@/shared/lib/view-models/vm';

export class ReviewFileGroupsSettingsVM extends VM {
  @observable accessor editing: CustomFileCategory | 'new' | null = null;
  @observable accessor draftName = '';
  @observable accessor draftPatterns = '';

  @computed
  private get lines() {
    return this.draftPatterns.split(/\r?\n/);
  }

  @computed
  get invalidLine() {
    return this.lines.findIndex(
      (line) => line.trim() && !isValidGroupPattern(line),
    );
  }

  @computed
  get canSave() {
    return (
      !!this.draftName.trim() &&
      this.invalidLine === -1 &&
      this.lines.some((line) => line.trim())
    );
  }

  @actionBound
  startEditing(group?: Exclude<FileGroup, string>) {
    this.editing = group?.id ?? 'new';
    this.draftName = group?.name ?? '';
    this.draftPatterns = group?.patterns.join('\n') ?? '';
  }

  @actionBound
  setDraftName(name: string) {
    this.draftName = name;
  }

  @actionBound
  setDraftPatterns(patterns: string) {
    this.draftPatterns = patterns;
  }

  @actionBound
  cancel() {
    this.editing = null;
  }

  @actionBound
  save() {
    if (!this.editing || !this.canSave) return;
    reviewFileGroups.save(
      this.draftName,
      [...new Set(this.lines.filter((line) => line.trim()))],
      this.editing === 'new' ? undefined : this.editing,
    );
    this.cancel();
  }

  @actionBound
  remove() {
    if (!this.editing || this.editing === 'new') return;
    reviewFileGroups.remove(this.editing);
    this.cancel();
  }

  focusName = (input: HTMLInputElement | null) => input?.focus();
}
