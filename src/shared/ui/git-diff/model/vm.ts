import {
  actionBound,
  compareShallow,
  computed,
  type IObservableValue,
  observable,
  observableRef,
  reaction,
  runInAction,
} from '@xmob/core';
import { createRef } from 'yummies/mobx';
import type {
  CreateDiffCommentInput,
  ReviewDiscussion,
  ReviewFileChange,
} from '@/shared/api/forge/review-contracts';
import type { AiLatestReview } from '@/shared/lib/ai/review-snapshot';
import type { AiReviewContext } from '@/shared/lib/ai/types';
import {
  getDiffFileElementId,
  getReviewFileKey,
} from '@/shared/lib/diff/diff-search';
import { getChangePatchStats } from '@/shared/lib/diff/parse-unified-diff';
import type { ReviewDiffDrafts } from '@/shared/lib/diff/review-session/drafts';
import type { ReviewDiffLayout } from '@/shared/lib/diff/review-session/layout';
import type { ReplyDraft } from '@/shared/lib/diff/review-session/replies';
import {
  type ReviewDiffScope,
  reviewSideBySideKey,
} from '@/shared/lib/diff/review-session/side-by-side';
import {
  createReviewDiscussionIndex,
  emptyReviewDiscussionIndex,
  type ReviewDiscussionIndex,
} from '@/shared/lib/gitlab/discussions/diff-discussions';
import { DiscussionNoteEdits } from '@/shared/lib/gitlab/discussions/discussion-note-editor';
import { getReviewedFilePath } from '@/shared/lib/reviewed-files/fingerprint';
import {
  deferDiffDecoration,
  deferDiffDecorationForScroll,
  preloadDiffWorker,
} from '@/shared/lib/syntax-highlight/diff-worker/queue';
import { getLanguageFromPath } from '@/shared/lib/syntax-highlight/languages/supported-languages';
import type { DiffFileContentLoader } from '@/shared/lib/syntax-highlight/types';
import { VM } from '@/shared/lib/view-models/vm';
import type { DraftNoteActions } from '@/shared/ui/add-to-review/model/draft';
import type { GitlabMarkdownScope } from '@/shared/ui/gitlab-markdown/model/vm';
import type { FileReviewContext } from '@/shared/ui/review-file-button/model/vm';
import { ReviewAiDiscussions } from '../ai/model/review/discussions';
import { trackAutoReview } from './auto-review/track';
import type { DiffSearchVM } from './diff-search';
import type { DiffThreadVersionHintInfo } from './discussion-rows';
import { FileGitDiff } from './file-git-diff';
import type { FileGitDiffContent } from './file-git-diff/content/content';
import type { DiffImageLoader } from './file-git-diff/content/images';
import type { ImageReviewContext } from './images/notes';
import { ReviewFilePager } from './paging/files';
import { DiffExpansionQueue } from './patch-loading/expansion-queue';

const BACKGROUND_EXPANDS = 2;

export type OnReviewedChange = (reviewed: boolean, byUser?: boolean) => void;

export interface GitDiffProps {
  changes: ReviewFileChange[];
  hiddenFileKeys?: ReadonlySet<string>;
  aiReview?: AiReviewContext;
  loadLatestAiReview?: (signal: AbortSignal) => Promise<AiLatestReview>;
  readAiDiscussions?: AiLatestReview['readDiscussions'];
  validateAiComment?: (signal: AbortSignal) => Promise<boolean>;
  drafts?: ReviewDiffDrafts;
  viewportLayout?: ReviewDiffLayout;
  singleFile?: boolean;
  onToggleSingleFile?: () => void;
  onSelectPageFile?: (fileKey: string) => void;
  sideBySideScope?: ReviewDiffScope;
  discussions: ReviewDiscussion[];
  discussionIndex?: ReviewDiscussionIndex;
  canComment: boolean;
  canSuggest?: boolean;
  draftReview?: DraftNoteActions;
  replyDraft?: (discussionId: string) => ReplyDraft;
  isSubmittingComment: boolean;
  submitCommentError: string | null;
  onAddComment: (
    input: CreateDiffCommentInput,
    signal?: AbortSignal,
  ) => Promise<boolean>;
  onClearSubmitError: () => void;
  fileReview?: FileReviewContext;
  autoReviewEnabled?: boolean;
  mergeRequestIid?: number;
  mergeRequestVersionId?: number;
  openFileHref?: (change: ReviewFileChange) => string | null;
  headBranch?: string | null;
  navigationProjectId?: number;
  headRef?: string | null;
  baseRef?: string | null;
  loadFileContent?: DiffFileContentLoader;
  loadRequestedPatch?: (
    change: ReviewFileChange,
    signal: AbortSignal,
  ) => Promise<{ patch: string; local: boolean }>;
  loadFileImage?: DiffImageLoader;
  imageReview?: ImageReviewContext;
  onResolveThread?: (discussionId: string, resolved: boolean) => void;
  resolvingDiscussionId?: string | null;
  getThreadVersionHint?: (
    discussionId: string,
    change: ReviewFileChange,
  ) => DiffThreadVersionHintInfo | undefined;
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
  readonly aiDiscussions = new ReviewAiDiscussions(this);
  readonly pager = new ReviewFilePager(this);
  readonly noteEdits = new DiscussionNoteEdits();
  @observable private accessor localSideBySide = false;

  @computed private get sideBySidePreference() {
    const scope = this.payload.sideBySideScope;
    return scope && reviewSideBySideKey(scope);
  }

  @computed get sideBySide() {
    return this.sideBySidePreference
      ? this.sideBySidePreference.value === true
      : this.localSideBySide;
  }

  @actionBound toggleSideBySide() {
    const preference = this.sideBySidePreference;
    if (preference) preference.value = !this.sideBySide;
    else this.localSideBySide = !this.localSideBySide;
  }

  private readonly fileModelCache = new Map<string, FileGitDiff>();
  fileByKey(key: string) {
    return this.fileModelCache.get(getDiffFileElementId(key));
  }
  private readonly collapsedExpands = new DiffExpansionQueue(
    (content: FileGitDiffContent, priority) =>
      content.expandCollapsedFile(priority),
    BACKGROUND_EXPANDS,
  );
  private bodyObserver?: IntersectionObserver;
  private readonly observedBodies = new Map<
    Element,
    (visible: boolean) => void
  >();
  private sizeObserver?: ResizeObserver;
  private readonly observedSizes = new Map<Element, (height: number) => void>();

  @computed get discussionIndex() {
    const { discussionIndex, discussions } = this.payload;
    return (
      discussionIndex ??
      (discussions.length
        ? createReviewDiscussionIndex(discussions)
        : emptyReviewDiscussionIndex)
    );
  }

  @computed get deferFileBodies() {
    const { changes } = this.payload;
    // A few hundred short lines across files can still mount hundreds of
    // row components on each tab switch, even with a small patch.
    if (changes.length >= 12) return true;
    let lines = 0;
    let patchSize = 0;
    for (const change of changes) {
      patchSize += change.diff?.length ?? 0;
      if (patchSize >= 250_000) return true;
      lines += getChangePatchStats(change).lines;
      if (changes.length > 1 && lines >= 160) return true;
    }
    return false;
  }

  watchFileBody(element: Element, show: (visible: boolean) => void) {
    if (typeof IntersectionObserver === 'undefined') {
      show(true);
      return;
    }
    this.bodyObserver ??= new IntersectionObserver(
      (entries) =>
        runInAction(() => {
          for (const entry of entries)
            this.observedBodies.get(entry.target)?.(entry.isIntersecting);
        }),
      { rootMargin: '500px 0px' },
    );
    this.observedBodies.set(element, show);
    this.bodyObserver.observe(element);
    return () => {
      this.observedBodies.delete(element);
      this.bodyObserver?.unobserve(element);
    };
  }

  watchFileSize(element: HTMLElement, remember: (height: number) => void) {
    if (typeof ResizeObserver === 'undefined') return;
    this.sizeObserver ??= new ResizeObserver((entries) => {
      for (const entry of entries)
        this.observedSizes.get(entry.target)?.(
          entry.borderBoxSize[0]?.blockSize ??
            entry.target.getBoundingClientRect().height,
        );
    });
    this.observedSizes.set(element, remember);
    this.sizeObserver.observe(element, { box: 'border-box' });
    return () => {
      this.observedSizes.delete(element);
      this.sizeObserver?.unobserve(element);
    };
  }

  private readonly offsets = new Map<HTMLElement, (top: number) => void>();
  private offsetObserver?: ResizeObserver;
  private offsetEvents?: AbortController;
  private offsetFrame = 0;

  private scheduleOffsets = () => {
    if (this.offsetFrame) return;
    this.offsetFrame = requestAnimationFrame(() => {
      this.offsetFrame = 0;
      const scrollY = window.scrollY;
      const positions = [...this.offsets].map(
        ([element, update]) =>
          [update, element.getBoundingClientRect().top + scrollY] as const,
      );
      runInAction(() => {
        for (const [update, top] of positions) update(top);
      });
    });
  };

  watchBodyOffset(element: HTMLElement, update: (top: number) => void) {
    if (!this.offsetEvents) {
      this.offsetEvents = new AbortController();
      const { signal } = this.offsetEvents;
      window.addEventListener('scroll', this.scheduleOffsets, {
        passive: true,
        signal,
      });
      window.addEventListener('resize', this.scheduleOffsets, { signal });
      if (typeof ResizeObserver !== 'undefined') {
        this.offsetObserver = new ResizeObserver(this.scheduleOffsets);
        this.offsetObserver.observe(document.body);
      }
    }
    this.offsets.set(element, update);
    this.offsetObserver?.observe(element);
    return () => {
      this.offsets.delete(element);
      this.offsetObserver?.unobserve(element);
    };
  }

  invalidateSearch() {
    this.payload.searchRegistration?.invalidateFiles();
  }

  @observableRef accessor reviewedStackAnchor: string | null = null;
  private reviewedStackFrame = 0;
  private stopAutoReview?: () => void;
  private inputEvents?: AbortController;
  private lastInputAt = -Infinity;
  private correctionFrame = 0;
  private correction = 0;
  private correctionTop = 0;
  private readonly noteInput = (event: Event) => {
    this.lastInputAt = performance.now();
    if (event instanceof WheelEvent && event.deltaY)
      deferDiffDecorationForScroll();
  };

  correctAboveViewport(scrollTop: number, delta: number) {
    if (!delta || performance.now() - this.lastInputAt < 200) return;
    if (this.correctionTop !== scrollTop) this.correction = 0;
    this.correctionTop = scrollTop;
    this.correction += delta;
    if (this.correctionFrame) return;
    this.correctionFrame = requestAnimationFrame(() => {
      this.correctionFrame = 0;
      if (
        window.scrollY === this.correctionTop &&
        performance.now() - this.lastInputAt >= 200
      )
        window.scrollBy({ top: this.correction, behavior: 'instant' });
      this.correction = 0;
    });
  }

  readonly listRef = createRef<HTMLDivElement>({
    onChange: (list) => {
      this.syncAutoReview(list);
      this.inputEvents?.abort();
      if (!list) return;
      this.inputEvents = new AbortController();
      this.pager.listen(list, this.inputEvents.signal);
      list.addEventListener('input', deferDiffDecoration, {
        capture: true,
        signal: this.inputEvents.signal,
      });
      let lastTop = window.scrollY;
      window.addEventListener(
        'scroll',
        () => {
          const top = window.scrollY;
          deferDiffDecorationForScroll(
            Math.abs(top - lastTop) >= window.innerHeight,
          );
          lastTop = top;
        },
        { passive: true, signal: this.inputEvents.signal },
      );
      for (const name of ['wheel', 'touchstart', 'pointerdown', 'keydown'])
        window.addEventListener(name, this.noteInput, {
          passive: true,
          capture: true,
          signal: this.inputEvents.signal,
        });
    },
  });

  private syncAutoReview(list: HTMLDivElement | null) {
    this.stopAutoReview?.();
    this.stopAutoReview =
      list && this.payload.autoReviewEnabled
        ? trackAutoReview(list, this.getAutoReviewTarget, this.autoReviewFile)
        : undefined;
  }

  private getAutoReviewTarget = (article: HTMLElement) => {
    if (article.dataset.diffAutoReviewable !== 'true') return undefined;
    const file = this.fileModelCache.get(article.id);
    if (!file) return undefined;
    const { effectiveDiff, autoReviewSuppressed, allowAutoReview } =
      file.content;
    const total = file.images ? 2 : file.meta.additions + file.meta.deletions;
    if (!total) return undefined;
    return {
      source: file.images ?? effectiveDiff,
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
        !file.getReviewState()?.autoMark()
      ) {
        return false;
      }
      file.content.setReviewed(true, 'auto');
      return true;
    });

  placeReviewedStack(fileKey: string, keepNextFilePosition = false) {
    this.reviewedStackAnchor = fileKey;
    const file = document.getElementById(getDiffFileElementId(fileKey));
    const header = file?.querySelector('header');
    const rect = header?.getBoundingClientRect();
    const top =
      rect && rect.bottom > 0 && rect.top < window.innerHeight
        ? Math.max(0, rect.top)
        : null;
    const stickyTop = header
      ? parseFloat(getComputedStyle(header).top) || 0
      : 0;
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
      if (top !== null) {
        const summaryTop = summary.getBoundingClientRect().top;
        const nextFile = keepNextFilePosition
          ? stack.parentElement?.querySelector<HTMLElement>(
              ':scope > [data-diff-reviewed-stack] ~ article:not([data-diff-in-reviewed-stack])',
            )
          : null;
        // Keep the next header in place while leaving the summary below the toolbar.
        const offset = nextFile
          ? Math.min(
              nextFile.getBoundingClientRect().top + nextFile.clientTop - top,
              summaryTop - stickyTop,
            )
          : summaryTop - top;
        if (offset) window.scrollBy({ top: offset, behavior: 'instant' });
      }
      if (transferFocus) summary.focus({ preventScroll: true });
    });
  }

  scheduleCollapsedExpand(content: FileGitDiffContent) {
    if (!content.effectiveDiff && !content.isLoadingCollapsedExpand)
      this.collapsedExpands.enqueue(content);
  }

  prioritizeCollapsedExpand(content: FileGitDiffContent) {
    this.collapsedExpands.prioritize(content);
  }

  cancelCollapsedExpand(content: FileGitDiffContent) {
    this.collapsedExpands.cancel(content);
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
    this.pager.mount(this.unmountSignal);
    reaction(
      () =>
        [this.payload.baseRef, this.payload.headRef, this.sideBySide] as const,
      ([base, head, split], [previousBase, previousHead]) => {
        if (!split || base !== previousBase || head !== previousHead) {
          for (const file of this.filesGitDiffs) file.resetComparison();
        }
      },
      { equals: compareShallow, signal: this.unmountSignal },
    );
    reaction(
      () => [this.payload.searchRegistration, this.visibleFiles] as const,
      ([search, files]) => {
        search?.registerFiles(
          this,
          files.map(
            (file) =>
              [
                file.fileKey,
                {
                  path: file.meta.searchFilePath,
                  get lines() {
                    return file.content.effectiveDiff &&
                      (!file.content.isContentCollapsed ||
                        (file.parent.pager.enabled &&
                          file.content.isInReviewedStack))
                      ? file.rows.searchLines
                      : [];
                  },
                },
                (rowId: string, signal?: AbortSignal) =>
                  file.navigation.scrollToSearchRow(rowId, signal),
              ] as const,
          ),
        );
      },
      {
        equals: compareShallow,
        fireImmediately: true,
        signal: this.unmountSignal,
      },
    );
    reaction(
      () =>
        [
          Boolean(this.payload.autoReviewEnabled),
          this.payload.hiddenFileKeys,
        ] as const,
      () => this.syncAutoReview(this.listRef.current),
      { signal: this.unmountSignal },
    );
    reaction(
      () => [...(this.payload.fileReview?.store.files.keys() ?? [])],
      () => this.restoreReviewedFiles(),
      {
        equals: compareShallow,
        fireImmediately: true,
        signal: this.unmountSignal,
      },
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

  private restoreReviewedFiles() {
    const { fileReview } = this.payload;
    if (!fileReview?.store.files.size) return;
    for (const file of this.filesGitDiffs)
      if (fileReview.store.files.has(getReviewedFilePath(file.change)))
        file.getReviewState();
  }

  private syncFiles(changes: ReviewFileChange[]) {
    const first = changes.find(
      (change) => change.diff && !change.generated_file,
    );
    if (first) {
      const language =
        getLanguageFromPath(first.new_path) ??
        getLanguageFromPath(first.old_path);
      if (language && typeof Worker !== 'undefined') {
        preloadDiffWorker({
          language,
          theme: this.globals.stores.theme.syntaxTheme,
          patch: first.diff,
        });
      }
    }
    const activeKeys = new Set<string>();

    const models = changes.map((change) => {
      const key = getDiffFileElementId(getReviewFileKey(change));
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
    this.restoreReviewedFiles();
  }

  willUnmount() {
    this.bodyObserver?.disconnect();
    this.observedBodies.clear();
    this.sizeObserver?.disconnect();
    this.observedSizes.clear();
    this.offsetObserver?.disconnect();
    this.offsetEvents?.abort();
    cancelAnimationFrame(this.offsetFrame);
    cancelAnimationFrame(this.correctionFrame);
    this.inputEvents?.abort();
    this.offsets.clear();
    this.payload.searchRegistration?.unregisterFiles(this);
    this.stopAutoReview?.();
    cancelAnimationFrame(this.reviewedStackFrame);
    for (const model of this.fileModelCache.values()) {
      model.dispose();
    }
    this.fileModelCache.clear();
  }
}
