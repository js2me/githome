import { observable } from '@xmob/core';
import { ReviewDiffDrafts } from '@/shared/lib/diff/review-session/drafts';
import { ReviewDiffLayout } from '@/shared/lib/diff/review-session/layout';
import { ReviewTabScroll } from '@/shared/lib/diff/review-session/scroll';
import { ReviewFileTreeState } from '@/shared/lib/diff/review-session/tree';
import type { ReviewPanel } from '@/shared/ui/review-workspace/ui/components/segments';

export class ReviewTabSession {
  readonly fileTree = new ReviewFileTreeState();
  readonly scroll = new ReviewTabScroll(this.fileTree.setRestoringScroll);
  readonly autoReview = observable({ enabled: false });
  filesPaneWidth: number | null = null;
  @observable accessor overviewPanel: ReviewPanel = 'description';
  @observable accessor generalDraft = '';
  private readonly layouts = new Map<string, ReviewDiffLayout>();
  private readonly revisions = new Map<string, ReviewDiffDrafts>();

  layout(revision: string) {
    let layout = this.layouts.get(revision);
    if (!layout) {
      layout = new ReviewDiffLayout();
      this.layouts.set(revision, layout);
    }
    return layout;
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
