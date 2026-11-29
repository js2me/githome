import { observable } from 'mobx';
import { ReviewDiffDrafts } from '@/shared/lib/diff/review-session/drafts';
import { ReviewTabScroll } from '@/shared/lib/diff/review-session/scroll';
import { ReviewFileTreeState } from '@/shared/lib/diff/review-session/tree';

export class ReviewTabSession {
  readonly fileTree: ReviewFileTreeState;
  readonly scroll: ReviewTabScroll;
  readonly autoReview = observable({ enabled: false });
  filesPaneWidth: number | null = null;
  @observable accessor overviewPanel: 'description' | 'discussion' | 'commits' =
    'description';
  @observable accessor generalDraft = '';
  private readonly revisions = new Map<string, ReviewDiffDrafts>();

  constructor(reviewId?: string) {
    this.fileTree = new ReviewFileTreeState(reviewId);
    this.scroll = new ReviewTabScroll(this.fileTree.setRestoringScroll);
  }

  drafts(revision: string) {
    let drafts = this.revisions.get(revision);
    if (!drafts) {
      drafts = new ReviewDiffDrafts();
      this.revisions.set(revision, drafts);
    }
    return drafts;
  }
}
