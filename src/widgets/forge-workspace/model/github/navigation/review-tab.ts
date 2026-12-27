import { actionBound } from '@xmob/core';
import { createRef } from 'yummies/mobx';
import { ReviewTabSession } from '@/features/workspace-navigation/model/review-tab-session';
import { MrFilesPane } from '@/shared/ui/review-workspace/model/files-pane';
import { MobileFilesPane } from '@/shared/ui/review-workspace/model/mobile-files-pane';
import type { ReviewPanel } from '@/shared/ui/review-workspace/ui/components/segments';
import { AutoReviewMode } from '@/widgets/code-review/model/auto-review-mode';

export class GithubReviewTab extends ReviewTabSession {
  readonly filesPane = new MrFilesPane(this);
  private scrollFrame = 0;
  readonly autoReviewMode = new AutoReviewMode(this.autoReview);
  readonly mobileFiles = new MobileFilesPane();
  readonly commitPicker = createRef<HTMLDetailsElement>();

  @actionBound selectPanel(panel: ReviewPanel) {
    this.overviewPanel = panel;
  }

  @actionBound selectFile(key: string, jump: (key: string) => void) {
    if (!this.mobileFiles.isOpen) return jump(key);
    this.mobileFiles.close();
    this.scheduleScroll(() => jump(key));
  }

  @actionBound revealChanges() {
    if (this.commitPicker.current) this.commitPicker.current.open = false;
    this.mobileFiles.close();
    this.scheduleScroll(() =>
      document.getElementById('mr-files-heading')?.scrollIntoView(),
    );
  }

  private scheduleScroll(scroll: () => void) {
    cancelAnimationFrame(this.scrollFrame);
    this.scrollFrame = requestAnimationFrame(scroll);
  }

  attach = (node: HTMLDivElement | null) => {
    if (!node) cancelAnimationFrame(this.scrollFrame);
    this.mobileFiles.attach(node);
    this.scroll.attach(node, true);
  };
}
