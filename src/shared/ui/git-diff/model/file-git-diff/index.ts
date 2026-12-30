import { computed } from '@xmob/core';
import type { GitLabMergeRequestChangeDC } from '@/shared/api/gitlab';
import { codexEnabledKey } from '@/shared/lib/ai/preferences';
import { FileReviewDraft } from '@/shared/lib/diff/review-session/drafts';
import { FileReviewState } from '@/shared/ui/review-file-button/model/vm';
import { FileAiDiscussions } from '../../ai/model/file-discussions';
import { FileDiffComparison } from '../side-by-side/comparison';
import type { GitDiffVM } from '../vm';
import { FileGitDiffContent } from './content/content';
import { FileGitDiffContextExpand } from './content/context-expand';
import { FileDiffHighlighting } from './content/highlighting';
import { FileGitDiffImages } from './content/images';
import { FileGitDiffComments } from './interaction/comments';
import { FileDiffViewport } from './interaction/file-viewport';
import { FileGitDiffLineSelection } from './interaction/line-selection';
import { FileGitDiffNavigation } from './interaction/navigation';
import { FileGitDiffMeta } from './meta';
import { FileGitDiffRows } from './rows';

export class FileGitDiff {
  readonly meta: FileGitDiffMeta;
  readonly content: FileGitDiffContent;
  readonly viewport: FileDiffViewport;

  constructor(
    readonly parent: GitDiffVM,
    change: GitLabMergeRequestChangeDC,
  ) {
    this.meta = new FileGitDiffMeta(this, change);
    this.content = new FileGitDiffContent(this);
    this.viewport = new FileDiffViewport(this);
    this.content.watchMissingPatch();
  }

  private navigationModel?: FileGitDiffNavigation;
  get navigation() {
    this.navigationModel ??= new FileGitDiffNavigation(this);
    return this.navigationModel;
  }

  private highlightModel?: FileDiffHighlighting;
  private imageModel?: FileGitDiffImages;
  private expandModel?: FileGitDiffContextExpand;
  private rowModel?: FileGitDiffRows;
  private selectionModel?: FileGitDiffLineSelection;
  private commentModel?: FileGitDiffComments;
  private fileDraft?: FileReviewDraft;
  private aiDiscussions?: FileAiDiscussions;
  private comparisonModel?: FileDiffComparison;

  get comparison() {
    this.comparisonModel ??= new FileDiffComparison(this);
    return this.comparisonModel;
  }

  resetComparison() {
    this.comparisonModel?.reset();
  }

  @computed get ai() {
    if (
      !this.parent.payload.aiReview ||
      typeof window === 'undefined' ||
      !window.githomeAi ||
      !codexEnabledKey.value
    )
      return undefined;
    this.aiDiscussions ??= new FileAiDiscussions(this);
    return this.aiDiscussions;
  }

  get highlighting() {
    this.highlightModel ??= new FileDiffHighlighting({
      parsed: () => this.content.parsed,
      theme: () => this.parent.globals.stores.theme.syntaxTheme,
      paths: () => [this.change.new_path, this.change.old_path],
      source: () => {
        if (!this.meta.canExpand) return undefined;
        const lines = this.expand.fileLines;
        return lines
          ? { lines, side: this.change.deleted_file ? 'old' : 'new' }
          : undefined;
      },
    });
    return this.highlightModel;
  }
  get images() {
    if (!this.meta.isImage) return undefined;
    this.imageModel ??= new FileGitDiffImages(this);
    return this.imageModel;
  }
  get expand() {
    this.expandModel ??= new FileGitDiffContextExpand(this);
    return this.expandModel;
  }
  get rows() {
    this.rowModel ??= new FileGitDiffRows(this);
    return this.rowModel;
  }
  get selection() {
    this.selectionModel ??= new FileGitDiffLineSelection(this);
    return this.selectionModel;
  }
  get comments() {
    this.commentModel ??= new FileGitDiffComments(this);
    return this.commentModel;
  }
  get draft() {
    this.fileDraft ??=
      this.parent.payload.drafts?.file(this.fileKey) ?? new FileReviewDraft();
    return this.fileDraft;
  }

  private reviewState?: FileReviewState;

  getReviewState() {
    if (!this.parent.payload.fileReview) return undefined;
    this.reviewState ??= new FileReviewState(() => {
      const context = this.parent.payload.fileReview;
      return context
        ? {
            review: context.store,
            head: context.head,
            base: context.base,
            change: this.change,
            onReviewedChange: this.content.setReviewed,
          }
        : undefined;
    });
    return this.reviewState;
  }

  get change() {
    return this.meta.change;
  }

  get fileKey() {
    return this.meta.fileKey;
  }

  syncChange(change: GitLabMergeRequestChangeDC) {
    if (change.diff !== this.change.diff) this.resetComparison();
    this.meta.syncChange(change);
  }

  dispose() {
    this.resetComparison();
    this.parent.cancelCollapsedExpand(this.content);
    this.reviewState?.dispose();
    this.content.dispose();
    this.imageModel?.dispose();
    this.expandModel?.dispose();
    this.selectionModel?.dispose();
    this.rowModel?.dispose();
    this.navigationModel?.dispose();
    this.viewport.dispose();
  }
}

export { getChangeBadge, getChangePath, getExpandFilePath } from './helpers';
