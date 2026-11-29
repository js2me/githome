import type { GitLabMergeRequestChangeDC } from '@/shared/api/gitlab';
import { FileReviewDraft } from '@/shared/lib/diff/review-session/drafts';
import type { GitDiffVM } from '../git-diff-vm';
import { FileGitDiffContent } from './content/content';
import { FileGitDiffContextExpand } from './content/context-expand';
import { FileDiffHighlighting } from './content/highlighting';
import { FileGitDiffImages } from './content/images';
import { FileGitDiffComments } from './interaction/comments';
import { FileGitDiffLineSelection } from './interaction/line-selection';
import { FileGitDiffNavigation } from './interaction/navigation';
import { FileGitDiffMeta } from './meta';
import { FileGitDiffRows } from './rows';

export class FileGitDiff {
  readonly meta: FileGitDiffMeta;
  readonly content: FileGitDiffContent;
  readonly highlighting: FileDiffHighlighting;
  readonly images?: FileGitDiffImages;
  readonly expand: FileGitDiffContextExpand;
  readonly rows: FileGitDiffRows;
  readonly selection: FileGitDiffLineSelection;
  readonly comments: FileGitDiffComments;
  readonly draft: FileReviewDraft;
  readonly navigation: FileGitDiffNavigation;

  constructor(
    readonly parent: GitDiffVM,
    change: GitLabMergeRequestChangeDC,
  ) {
    this.meta = new FileGitDiffMeta(this, change);
    this.draft =
      parent.payload.drafts?.file(this.fileKey) ?? new FileReviewDraft();
    this.content = new FileGitDiffContent(this);
    this.highlighting = new FileDiffHighlighting(this);
    if (this.meta.isImage) this.images = new FileGitDiffImages(this);
    this.expand = new FileGitDiffContextExpand(this);
    this.rows = new FileGitDiffRows(this);
    this.selection = new FileGitDiffLineSelection(this);
    this.comments = new FileGitDiffComments(this);
    this.navigation = new FileGitDiffNavigation(this);
  }

  get change() {
    return this.meta.change;
  }

  get fileKey() {
    return this.meta.fileKey;
  }

  syncChange(change: GitLabMergeRequestChangeDC) {
    this.meta.syncChange(change);
  }

  dispose() {
    this.parent.cancelCollapsedExpand(this.content);
    this.content.dispose();
    this.images?.dispose();
    this.expand.dispose();
    this.selection.dispose();
    this.navigation.dispose();
  }
}

export { getChangeBadge, getChangePath, getExpandFilePath } from './helpers';
