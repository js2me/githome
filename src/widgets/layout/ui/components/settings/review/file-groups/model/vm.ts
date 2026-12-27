import { actionBound, computed, observable } from '@xmob/core';
import {
  type ChangeFileCategory,
  isCustomFileCategory,
  isEditablePresetFileCategory,
} from '@/shared/lib/file-tree/change-file-category';
import {
  type FileGroup,
  getFileGroupId,
  getFileGroupPatterns,
  isValidGroupPattern,
  reviewFileGroups,
} from '@/shared/lib/file-tree/grouping/preferences';
import { VM } from '@/shared/lib/view-models/vm';
import { FileGroupReorder } from './reorder';

export class ReviewFileGroupsSettingsVM extends VM {
  readonly reorder = new FileGroupReorder();
  @observable accessor editing: ChangeFileCategory | 'new' | null = null;
  @observable accessor draftName = '';
  @observable accessor draftPatterns = '';
  @observable accessor confirmingRestore = false;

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
  get editingPreset() {
    return isEditablePresetFileCategory(this.editing);
  }

  @computed
  get canSave() {
    return (
      this.invalidLine === -1 &&
      (this.editingPreset ||
        (!!this.draftName.trim() && this.lines.some((line) => line.trim())))
    );
  }

  @actionBound
  startEditing(group?: FileGroup) {
    if (group === 'implementation') return;
    this.editing = group ? getFileGroupId(group) : 'new';
    this.draftName =
      group && typeof group !== 'string' && 'name' in group ? group.name : '';
    this.draftPatterns = group ? getFileGroupPatterns(group).join('\n') : '';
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
    const patterns = [...new Set(this.lines.filter((line) => line.trim()))];
    if (isEditablePresetFileCategory(this.editing)) {
      reviewFileGroups.savePreset(this.editing, patterns);
    } else if (this.editing === 'new' || isCustomFileCategory(this.editing)) {
      reviewFileGroups.save(
        this.draftName,
        patterns,
        this.editing === 'new' ? undefined : this.editing,
      );
    }
    this.cancel();
  }

  @actionBound
  remove() {
    if (!isCustomFileCategory(this.editing)) return;
    reviewFileGroups.remove(this.editing);
    this.cancel();
  }

  @actionBound
  resetPreset() {
    if (!isEditablePresetFileCategory(this.editing)) return;
    reviewFileGroups.resetPreset(this.editing);
    this.cancel();
  }

  @actionBound
  requestRestore() {
    if (reviewFileGroups.isDefault) return;
    if (
      this.editing ||
      reviewFileGroups.items.some((group) => typeof group !== 'string')
    ) {
      this.confirmingRestore = true;
    } else {
      this.restoreDefaults();
    }
  }

  @actionBound
  cancelRestore() {
    this.confirmingRestore = false;
  }

  @actionBound
  restoreDefaults() {
    reviewFileGroups.restoreDefaults();
    this.reorder.cancel();
    this.cancel();
    this.cancelRestore();
  }

  focusField = (input: HTMLInputElement | HTMLTextAreaElement | null) =>
    input?.focus();

  willUnmount() {
    this.reorder.cancel();
  }
}
