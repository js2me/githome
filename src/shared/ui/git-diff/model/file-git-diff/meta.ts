import { actionBound, computed, observable } from 'mobx';
import type { GitLabMergeRequestChangeDC } from '@/shared/api/gitlab';
import { getDiffFileKey } from '@/shared/lib/diff/diff-search';
import { getUnifiedDiffStats } from '@/shared/lib/diff/parse-unified-diff';
import { isImageChange } from '@/shared/lib/gitlab/diff/is-image-change';
import {
  getFileLevelThreadsForChange,
  indexDiffDiscussionsForChange,
} from '@/shared/lib/gitlab/discussions/diff-discussions';
import type { FileGitDiff } from '.';
import { getChangeBadge, getChangePath, getExpandFilePath } from './helpers';

export class FileGitDiffMeta {
  @observable accessor change: GitLabMergeRequestChangeDC;

  constructor(
    private readonly file: FileGitDiff,
    change: GitLabMergeRequestChangeDC,
  ) {
    this.change = change;
  }

  @computed
  get isDiffContentHidden() {
    const { content } = this.file;

    return this.isAutoCollapsed && !content.isFileExpanded;
  }

  @computed
  get isAutoReviewable() {
    const { content, images, parent } = this.file;
    if (
      !parent.payload.onAutoReviewFile ||
      !this.file.navigation.showBody ||
      content.isReviewed ||
      !content.isFileExpanded ||
      content.isContentCollapsed ||
      this.isDiffContentHidden
    ) {
      return false;
    }
    return images
      ? [images.before, images.after].every(
          ({ status }) => status === 'ready' || status === 'missing',
        )
      : Boolean(content.parsed && !content.showTooLargeBanner);
  }

  @computed
  get isImage() {
    return isImageChange(this.change);
  }

  @actionBound
  syncChange(change: GitLabMergeRequestChangeDC) {
    const prev = this.change;

    if (
      prev.old_path === change.old_path &&
      prev.new_path === change.new_path &&
      prev.diff?.trim() &&
      !change.diff?.trim()
    ) {
      this.change = { ...change, diff: prev.diff };
      return;
    }

    this.change = change;
  }

  @computed
  get fileKey() {
    return getDiffFileKey(this.change.old_path, this.change.new_path);
  }

  @computed
  get badge() {
    return getChangeBadge(this.change);
  }

  @computed
  get filePath() {
    return getExpandFilePath(this.change);
  }

  @computed
  get fileRef() {
    return this.change.deleted_file
      ? (this.file.parent.payload.baseRef ?? null)
      : (this.file.parent.payload.headRef ?? null);
  }

  @computed
  get canExpand() {
    return Boolean(
      this.file.parent.payload.loadFileContent && this.fileRef && this.filePath,
    );
  }

  @computed
  get isAutoCollapsed() {
    const change = this.change;

    return !this.isImage && !change.too_large && Boolean(change.generated_file);
  }

  @computed
  get searchFilePath() {
    return getChangePath(this.change);
  }

  @computed
  get isActive() {
    return this.file.parent.payload.activeFile?.get() === this.fileKey;
  }

  @computed
  get discussions() {
    return this.file.parent.payload.discussions;
  }

  @computed
  get threadIndex() {
    return indexDiffDiscussionsForChange(this.discussions, this.change);
  }

  @computed
  get fileThreads() {
    return getFileLevelThreadsForChange(this.discussions, this.change);
  }

  @computed
  get isLazyCollapsed() {
    const change = this.change;

    return (
      !this.isImage &&
      !change.too_large &&
      !change.generated_file &&
      !change.diff?.trim() &&
      this.canExpand
    );
  }

  @computed
  private get diffStats() {
    return getUnifiedDiffStats(this.file.content.effectiveDiff);
  }

  @computed
  private get showCollapsedStats() {
    const { content } = this.file;
    const hasApiStats =
      this.change.added_lines != null || this.change.removed_lines != null;

    if (!hasApiStats) {
      return false;
    }

    if (this.isDiffContentHidden) {
      return true;
    }

    return this.isLazyCollapsed && !content.effectiveDiff;
  }

  @computed
  get additions() {
    return this.showCollapsedStats
      ? (this.change.added_lines ?? 0)
      : this.diffStats.additions;
  }

  @computed
  get deletions() {
    return this.showCollapsedStats
      ? (this.change.removed_lines ?? 0)
      : this.diffStats.deletions;
  }

  @computed
  get deferredBodyHeight() {
    const { hunks, lines } = this.diffStats;
    if (!hunks && !lines) return this.reservedBodyMinHeight ?? '3rem';
    return `calc(${lines} * var(--diff-code-font-size) * var(--diff-code-line-height) + ${hunks * 34}px)`;
  }

  @computed
  get reservedBodyLineCount() {
    const change = this.change;
    const { content } = this.file;

    if (this.isDiffContentHidden) {
      return 0;
    }

    if (change.too_large && !content.effectiveDiff) {
      return 0;
    }

    const lineStats = (change.added_lines ?? 0) + (change.removed_lines ?? 0);
    if (lineStats > 0) {
      return (
        Math.ceil(lineStats * 1.6) + Math.max(1, Math.ceil(lineStats / 15))
      );
    }

    return 0;
  }

  @computed
  get reservedBodyMinHeight(): string | undefined {
    if (this.isImage) return undefined;

    const { content } = this.file;

    if (content.effectiveDiff) {
      return undefined;
    }

    if (this.isDiffContentHidden) {
      return '6.5rem';
    }

    const change = this.change;
    if (change.too_large) {
      return '5rem';
    }

    const lines = this.reservedBodyLineCount;
    if (lines === 0) {
      return undefined;
    }

    return `calc(${lines} * var(--diff-code-font-size) * var(--diff-code-line-height) + 2rem)`;
  }
}
