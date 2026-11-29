import {
  actionBound,
  compareShallow,
  computed,
  type IObservableValue,
  observableRef,
  reaction,
  runInAction,
} from 'mobx';
import type { ReactNode } from 'react';
import { createRef } from 'yummies/mobx';
import type {
  CreateDiffCommentInput,
  ReviewDiscussion,
  ReviewFileChange,
} from '@/shared/api/forge/review-contracts';
import {
  getDiffFileElementId,
  getDiffFileKey,
} from '@/shared/lib/diff/diff-search';
import type { ReviewDiffDrafts } from '@/shared/lib/diff/review-session/drafts';
import type { DiffFileContentLoader } from '@/shared/lib/syntax-highlight/types';
import { VM } from '@/shared/lib/view-models/vm';
import type { GitlabMarkdownScope } from '@/shared/ui/gitlab-markdown/model';
import { trackAutoReview } from './auto-review/track';
import type { DiffSearchVM } from './diff-search';
import { FileGitDiff } from './file-git-diff';
import type { FileGitDiffContent } from './file-git-diff/content/content';
import type { DiffImageLoader } from './file-git-diff/content/images';

const MAX_CONCURRENT_COLLAPSED_EXPANDS = 2;

export type OnReviewedChange = (reviewed: boolean, byUser?: boolean) => void;

export interface GitDiffProps {
  changes: ReviewFileChange[];
  hiddenFileKeys?: ReadonlySet<string>;
  drafts?: ReviewDiffDrafts;
  discussions: ReviewDiscussion[];
  canComment: boolean;
  isSubmittingComment: boolean;
  submitCommentError: string | null;
  onAddComment: (input: CreateDiffCommentInput) => Promise<boolean>;
  onClearSubmitError: () => void;
  renderFileAction?: (
    change: ReviewFileChange,
    onReviewedChange: OnReviewedChange,
  ) => ReactNode;
  onAutoReviewFile?: (
    change: ReviewFileChange,
    article: HTMLElement,
  ) => boolean;
  mergeRequestIid?: number;
  mergeRequestVersionId?: number;
  openFileHref?: (change: ReviewFileChange) => string | null;
  headBranch?: string | null;
  headRef?: string | null;
  baseRef?: string | null;
  loadFileContent?: DiffFileContentLoader;
  loadFileImage?: DiffImageLoader;
  onResolveThread?: (discussionId: string, resolved: boolean) => void;
  resolvingDiscussionId?: string | null;
  onReplyThread?: (discussionId: string, body: string) => Promise<boolean>;
  replyingDiscussionId?: string | null;
  replyErrorDiscussionId?: string | null;
  replyError?: string | null;
  onClearReplyError?: () => void;
  currentUserId?: number | null;
  onUpdateDiscussionNote?: (
    discussionId: string,
    noteId: number,
    body: string,
  ) => Promise<boolean>;
  onDeleteDiscussionNote?: (
    discussionId: string,
    noteId: number,
  ) => Promise<boolean>;
  updatingNoteKey?: string | null;
  deletingNoteKey?: string | null;
  updateNoteError?: string | null;
  deleteNoteErrorKey?: string | null;
  deleteNoteError?: string | null;
  onClearUpdateNoteError?: () => void;
  onClearDeleteNoteError?: () => void;
  activeFile?: IObservableValue<string | null>;
  onActiveFileChange?: (fileKey: string) => void;
  markdownScope?: GitlabMarkdownScope;
}

interface GitDiffPayload extends GitDiffProps {
  searchRegistration: DiffSearchVM | null;
}

export class GitDiffVM extends VM<GitDiffPayload> {
  private readonly fileModelCache = new Map<string, FileGitDiff>();
  private readonly pendingCollapsedExpands = new Set<FileGitDiffContent>();
  private activeCollapsedExpands = 0;
  private bodyObserver?: IntersectionObserver;
  private readonly observedBodies = new Map<Element, () => void>();

  @computed get deferFileBodies() {
    const { changes } = this.payload;
    if (changes.length >= 80) return true;
    let patchSize = 0;
    for (const change of changes) {
      patchSize += change.diff?.length ?? 0;
      if (patchSize >= 250_000) return true;
    }
    return false;
  }

  watchFileBody(element: Element, show: () => void) {
    if (typeof IntersectionObserver === 'undefined') {
      show();
      return;
    }
    this.bodyObserver ??= new IntersectionObserver(
      (entries) => {
        runInAction(() => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const reveal = this.observedBodies.get(entry.target);
            this.observedBodies.delete(entry.target);
            this.bodyObserver?.unobserve(entry.target);
            reveal?.();
          }
        });
      },
      { rootMargin: '500px 0px' },
    );
    this.observedBodies.set(element, show);
    this.bodyObserver.observe(element);
    return () => {
      this.observedBodies.delete(element);
      this.bodyObserver?.unobserve(element);
    };
  }

  @observableRef accessor reviewedStackAnchor: string | null = null;
  private reviewedStackFrame = 0;
  private stopAutoReview?: () => void;
  readonly listRef = createRef<HTMLDivElement>({
    onChange: (list) => this.syncAutoReview(list),
  });

  private syncAutoReview(list: HTMLDivElement | null) {
    this.stopAutoReview?.();
    this.stopAutoReview =
      list && this.payload.onAutoReviewFile
        ? trackAutoReview(list, this.getAutoReviewTarget, this.autoReviewFile)
        : undefined;
  }

  private getAutoReviewTarget = (article: HTMLElement) => {
    if (article.dataset.diffAutoReviewable !== 'true') return undefined;
    const file = this.fileModelCache.get(article.id);
    if (!file) return undefined;
    const { parsed, autoReviewSuppressed, allowAutoReview } = file.content;
    const total = file.images
      ? 2
      : (parsed?.additions ?? 0) + (parsed?.deletions ?? 0);
    if (!total) return undefined;
    return {
      source: file.images ?? parsed,
      total,
      suppressed: autoReviewSuppressed,
      allowAutoReview,
    };
  };

  autoReviewFile = (article: HTMLElement) =>
    runInAction(() => {
      const file = this.fileModelCache.get(article.id);
      if (
        !file?.meta.isAutoReviewable ||
        file.content.autoReviewSuppressed ||
        !this.payload.onAutoReviewFile?.(file.meta.change, article)
      ) {
        return false;
      }
      file.content.setReviewed(true, 'auto');
      return true;
    });

  placeReviewedStack(fileKey: string) {
    this.reviewedStackAnchor = fileKey;
    const file = document.getElementById(getDiffFileElementId(fileKey));
    const rect = file?.querySelector('header')?.getBoundingClientRect();
    const top =
      rect && rect.bottom > 0 && rect.top < window.innerHeight
        ? Math.max(0, rect.top)
        : null;
    const transferFocus = file?.contains(document.activeElement);
    const previousStack =
      file?.parentElement?.querySelector<HTMLDetailsElement>(
        ':scope > [data-diff-reviewed-stack]',
      );
    if (previousStack?.open) previousStack.open = false;

    cancelAnimationFrame(this.reviewedStackFrame);
    // Wait until the stack replaces the clicked card in the DOM.
    this.reviewedStackFrame = requestAnimationFrame(() => {
      if (!file?.hasAttribute('data-diff-in-reviewed-stack')) return;
      const stack = file.parentElement?.querySelector<HTMLDetailsElement>(
        ':scope > [data-diff-reviewed-stack]',
      );
      const summary = stack?.querySelector('summary');
      // The user can reopen an existing stack before the next frame.
      if (!stack || !summary || stack.open) return;
      const offset =
        top === null ? 0 : summary.getBoundingClientRect().top - top;
      if (offset) {
        window.scrollBy({
          top: offset,
          behavior: 'instant',
        });
      }
      if (transferFocus) summary.focus({ preventScroll: true });
    });
  }

  scheduleCollapsedExpand(content: FileGitDiffContent) {
    if (
      content.effectiveDiff ||
      content.isLoadingCollapsedExpand ||
      this.pendingCollapsedExpands.has(content)
    ) {
      return;
    }

    this.pendingCollapsedExpands.add(content);
    this.runCollapsedExpandQueue();
  }

  cancelCollapsedExpand(content: FileGitDiffContent) {
    this.pendingCollapsedExpands.delete(content);
  }

  private runCollapsedExpandQueue() {
    while (
      this.activeCollapsedExpands < MAX_CONCURRENT_COLLAPSED_EXPANDS &&
      this.pendingCollapsedExpands.size > 0
    ) {
      const content = this.pendingCollapsedExpands.values().next().value!;
      this.pendingCollapsedExpands.delete(content);
      this.activeCollapsedExpands += 1;

      void content
        .expandCollapsedFile()
        .catch(() => undefined)
        .finally(() => {
          this.activeCollapsedExpands -= 1;
          this.runCollapsedExpandQueue();
        });
    }
  }

  @observableRef accessor filesGitDiffs: FileGitDiff[] = [];

  @computed get visibleFiles() {
    const { hiddenFileKeys } = this.payload;
    return hiddenFileKeys?.size
      ? this.filesGitDiffs.filter(({ fileKey }) => !hiddenFileKeys.has(fileKey))
      : this.filesGitDiffs;
  }

  @computed get canCollapseViewedFiles() {
    return this.visibleFiles.some(
      ({ content }) => content.isReviewed && !content.isInReviewedStack,
    );
  }

  @actionBound collapseViewedFiles() {
    const expanded = this.visibleFiles.filter(
      ({ content }) => content.isReviewed && !content.isInReviewedStack,
    );
    const first = expanded[0];
    if (!first) return;
    this.placeReviewedStack(first.fileKey);
    for (const file of expanded) file.content.moveToReviewedStack();
  }

  willMount() {
    reaction(
      () =>
        [
          Boolean(this.payload.onAutoReviewFile),
          this.payload.hiddenFileKeys,
        ] as const,
      () => this.syncAutoReview(this.listRef.current),
      { signal: this.unmountSignal },
    );
    reaction(
      () => this.payload.changes.slice(),
      (changes) => this.syncFiles(changes),
      {
        equals: compareShallow,
        fireImmediately: true,
        signal: this.unmountSignal,
      },
    );
  }

  private syncFiles(changes: ReviewFileChange[]) {
    const activeKeys = new Set<string>();

    const models = changes.map((change) => {
      const key = getDiffFileElementId(
        getDiffFileKey(change.old_path, change.new_path),
      );
      activeKeys.add(key);

      let model = this.fileModelCache.get(key);
      if (!model) {
        model = new FileGitDiff(this, change);
        this.fileModelCache.set(key, model);
      } else {
        model.syncChange(change);
      }

      return model;
    });

    for (const [key, model] of this.fileModelCache) {
      if (!activeKeys.has(key)) {
        model.dispose();
        this.fileModelCache.delete(key);
      }
    }

    this.filesGitDiffs = models;
  }

  willUnmount() {
    this.bodyObserver?.disconnect();
    this.observedBodies.clear();
    this.stopAutoReview?.();
    cancelAnimationFrame(this.reviewedStackFrame);
    for (const model of this.fileModelCache.values()) {
      model.dispose();
    }
    this.fileModelCache.clear();
  }
}
