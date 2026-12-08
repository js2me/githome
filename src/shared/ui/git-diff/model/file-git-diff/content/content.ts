import { actionBound, computed, observable, reaction, runInAction } from 'mobx';
import {
  buildDeletedFileUnifiedDiff,
  buildNewFileUnifiedDiff,
} from '@/shared/lib/diff/build-synthetic-diff';
import { parseUnifiedDiff } from '@/shared/lib/diff/parse-unified-diff';
import { buildModifiedPatch } from '@/shared/lib/diff/synthesis/modified-patch';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { FileGitDiff } from '..';
import { DisposableModel } from '../disposable';

const shouldStartExpanded = (file: FileGitDiff) => !file.meta.isAutoCollapsed;

export class FileGitDiffContent extends DisposableModel {
  private patchAbort?: AbortController;

  @observable accessor isFileExpanded = false;
  @observable accessor isReviewed = false;
  @observable accessor isInReviewedStack = false;
  @observable accessor autoReviewSuppressed = false;
  @observable accessor isContentCollapsed = false;
  @observable accessor expandedDiff: string | null = null;
  @observable private accessor collapsedExpandErrorValue: Error | null = null;

  get collapsedExpandError() {
    return this.collapsedExpandErrorValue?.message ?? null;
  }
  @observable accessor isLoadingCollapsedExpand = false;
  @observable accessor resolvedDiff: string | null = null;
  @observable accessor isResolvingDiff = false;

  constructor(private readonly file: FileGitDiff) {
    super();
    this.isFileExpanded = shouldStartExpanded(this.file);
    if (!this.file.meta.isImage && !this.file.change.diff?.trim())
      this.setupReactions();
  }

  @actionBound
  setReviewed(reviewed: boolean, source: boolean | 'auto' = false) {
    if (!reviewed && source === true) this.autoReviewSuppressed = true;
    if (this.isReviewed === reviewed) return;
    this.isReviewed = reviewed;

    // A restored mark starts in the stack. An automatic mark in this visit
    // only changes the status and leaves the user's current view in place.
    if (
      reviewed &&
      source !== 'auto' &&
      (source || !this.file.comments.isEditingComment)
    ) {
      if (source === true)
        this.file.parent.placeReviewedStack(this.file.fileKey);
      this.moveToReviewedStack();
    } else if (!reviewed && this.isInReviewedStack) {
      this.isInReviewedStack = false;
      this.isContentCollapsed = false;
      this.file.parent.invalidateSearch();
    }
  }

  @actionBound
  moveToReviewedStack() {
    this.isInReviewedStack = true;
    this.isContentCollapsed = true;
    this.file.parent.invalidateSearch();
  }

  @actionBound
  allowAutoReview() {
    this.autoReviewSuppressed = false;
  }

  @computed
  get effectiveDiff() {
    const { meta } = this.file;

    if (meta.isImage || meta.isDiffContentHidden) {
      return '';
    }

    return meta.change.diff || this.expandedDiff || this.resolvedDiff || '';
  }

  private parsedCache?: {
    patch: string;
    value: ReturnType<typeof parseUnifiedDiff>;
  };

  @computed
  get parsed() {
    const patch = this.effectiveDiff;
    if (!patch) return null;
    if (this.parsedCache?.patch === patch) return this.parsedCache.value;
    const value = parseUnifiedDiff(patch);
    this.parsedCache = { patch, value };
    return value;
  }

  @computed
  get showTooLargeBanner() {
    const { change } = this.file.meta;

    return (
      Boolean(change.too_large) &&
      !change.diff?.trim() &&
      !this.expandedDiff &&
      !this.resolvedDiff
    );
  }

  @actionBound
  async copyFileContent() {
    const { meta, parent } = this.file;
    const loadFileContent = parent.payload.loadFileContent;

    if (!loadFileContent || !meta.fileRef) {
      return this.effectiveDiff;
    }

    return loadFileContent(meta.filePath, meta.fileRef);
  }

  @actionBound
  async expandCollapsedFile(priority = false) {
    const { change } = this.file.meta;
    const { headRef, baseRef, loadFileContent } = this.file.parent.payload;

    if (change.too_large) {
      return;
    }

    if (change.diff?.trim()) {
      this.isFileExpanded = true;
      this.file.parent.invalidateSearch();
      return;
    }

    if (!loadFileContent) {
      return;
    }

    if (this.isLoadingCollapsedExpand) {
      return;
    }

    this.isLoadingCollapsedExpand = true;
    this.collapsedExpandErrorValue = null;

    this.patchAbort = new AbortController();
    const { signal } = this.patchAbort;
    try {
      let patch: string | undefined;
      if (change.new_file && headRef) {
        const content = await loadFileContent(
          change.new_path,
          headRef,
          priority,
        );
        if (signal.aborted) return;
        patch = buildNewFileUnifiedDiff(change.new_path, content);
      } else if (change.deleted_file && baseRef) {
        const content = await loadFileContent(
          change.old_path,
          baseRef,
          priority,
        );
        if (signal.aborted) return;
        patch = buildDeletedFileUnifiedDiff(change.old_path, content);
      } else if (headRef && baseRef) {
        const [oldContent, newContent] = await Promise.all([
          loadFileContent(change.old_path, baseRef, priority),
          loadFileContent(change.new_path, headRef, priority),
        ]);
        patch = await buildModifiedPatch(
          [change.old_path, change.new_path, oldContent, newContent],
          signal,
        );
      }

      if (signal.aborted) return;
      runInAction(() => {
        if (patch !== undefined) this.expandedDiff = patch;
        this.isFileExpanded = true;
        this.file.parent.invalidateSearch();
      });
    } catch (error) {
      if (signal.aborted) return;
      runInAction(() => {
        this.collapsedExpandErrorValue =
          error instanceof Error
            ? error
            : new LocalizedError('diff.couldNotLoadDiff2');
      });
    } finally {
      this.patchAbort = undefined;
      if (!signal.aborted) {
        runInAction(() => {
          this.isLoadingCollapsedExpand = false;
        });
      }
    }
  }

  protected override onDispose() {
    this.patchAbort?.abort();
  }

  @actionBound
  toggleFileExpanded() {
    if (this.isFileExpanded) {
      this.isContentCollapsed = !this.isContentCollapsed;
      this.file.parent.invalidateSearch();
      return;
    }

    this.isContentCollapsed = false;
    void this.expandCollapsedFile(true);
  }

  @actionBound
  resetOnPathChange() {
    this.isFileExpanded = shouldStartExpanded(this.file);
    this.isContentCollapsed = this.isInReviewedStack;
    this.expandedDiff = null;
    this.collapsedExpandErrorValue = null;
    this.resolvedDiff = null;
    this.isLoadingCollapsedExpand = false;
    this.isResolvingDiff = false;
  }

  private setupReactions() {
    this.disposers.push(
      reaction(
        () => ({
          isLazyCollapsed: this.file.meta.isLazyCollapsed,
          hasDiff: Boolean(this.effectiveDiff),
          isLoadingCollapsedExpand: this.isLoadingCollapsedExpand,
          isResolvingDiff: this.isResolvingDiff,
          collapsedExpandError: this.collapsedExpandError,
        }),
        (state) => {
          if (
            !state.isLazyCollapsed ||
            state.hasDiff ||
            state.isLoadingCollapsedExpand ||
            state.isResolvingDiff ||
            state.collapsedExpandError
          ) {
            return;
          }

          this.file.parent.scheduleCollapsedExpand(this);
        },
        { fireImmediately: true },
      ),
    );

    this.disposers.push(
      reaction(
        () =>
          [
            this.file.meta.change.new_path,
            this.file.meta.change.old_path,
          ] as const,
        () => {
          this.resetOnPathChange();
          this.file.expand.resetOnPathChange();
        },
      ),
    );

    this.disposers.push(
      reaction(
        () => ({
          diff: this.file.meta.change.diff,
          deletedFile: this.file.meta.change.deleted_file,
          newFile: this.file.meta.change.new_file,
          newPath: this.file.meta.change.new_path,
          oldPath: this.file.meta.change.old_path,
          headRef: this.file.parent.payload.headRef,
          baseRef: this.file.parent.payload.baseRef,
          loadFileContent: this.file.parent.payload.loadFileContent,
          isDiffContentHidden: this.file.meta.isDiffContentHidden,
        }),
        (source) => {
          const hadResolvedDiff = this.resolvedDiff !== null;
          this.resolvedDiff = null;
          this.isResolvingDiff = false;
          if (hadResolvedDiff) this.file.parent.invalidateSearch();

          if (
            source.diff?.trim() ||
            !source.loadFileContent ||
            source.isDiffContentHidden ||
            this.file.meta.isLazyCollapsed
          ) {
            return;
          }

          const ref = source.deletedFile ? source.baseRef : source.headRef;
          const path = source.deletedFile ? source.oldPath : source.newPath;

          if (!ref || !path || (!source.newFile && !source.deletedFile)) {
            return;
          }

          let cancelled = false;
          this.isResolvingDiff = true;

          void source.loadFileContent!(path, ref)
            .then((content) => {
              if (cancelled) {
                return;
              }

              runInAction(() => {
                this.resolvedDiff = source.deletedFile
                  ? buildDeletedFileUnifiedDiff(path, content)
                  : buildNewFileUnifiedDiff(path, content);
                this.file.parent.invalidateSearch();
              });
            })
            .catch(() => {
              if (!cancelled) {
                runInAction(() => {
                  this.resolvedDiff = null;
                });
              }
            })
            .finally(() => {
              if (!cancelled) {
                runInAction(() => {
                  this.isResolvingDiff = false;
                });
              }
            });

          return () => {
            cancelled = true;
          };
        },
      ),
    );
  }
}
