import {
  actionBound,
  compareShallow,
  computed,
  observable,
  reaction,
  runInAction,
} from '@xmob/core';
import {
  buildDeletedFileUnifiedDiff,
  buildNewFileUnifiedDiff,
} from '@/shared/lib/diff/build-synthetic-diff';
import { parseUnifiedDiff } from '@/shared/lib/diff/parse-unified-diff';
import { reconstructFilePatch } from '@/shared/lib/diff/synthesis/reconstruct-file-patch';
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
  @observable accessor localPatch = false;
  @observable private accessor collapsedExpandErrorValue: Error | null = null;

  get collapsedExpandError() {
    return this.collapsedExpandErrorValue?.message ?? null;
  }
  get expansionBlocked() {
    const error = this.collapsedExpandErrorValue;
    return (
      error instanceof LocalizedError &&
      [
        'reviewPatch.unsupported',
        'reviewPatch.binary',
        'reviewPatch.tooLarge',
        'reviewPatch.changed',
      ].includes(error.key)
    );
  }
  @observable accessor isLoadingCollapsedExpand = false;
  @observable accessor resolvedDiff: string | null = null;
  @observable accessor isResolvingDiff = false;

  constructor(private readonly file: FileGitDiff) {
    super();
    this.isFileExpanded = shouldStartExpanded(this.file);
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
      !this.file.parent.pager?.enabled &&
      (source || !this.file.comments.isEditingComment)
    ) {
      if (source === true)
        this.file.parent.placeReviewedStack(this.file.fileKey, true);
      this.moveToReviewedStack();
    } else if (!reviewed) this.leaveReviewedStack();
  }

  @actionBound
  leaveReviewedStack() {
    if (!this.isInReviewedStack) return;
    this.isInReviewedStack = false;
    this.isContentCollapsed = false;
    this.file.parent.invalidateSearch();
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
    return this.file.meta.isDiffContentHidden ? '' : this.availableDiff;
  }

  @computed
  get availableDiff() {
    const { meta } = this.file;
    if (meta.isImage) return '';
    return meta.change.diff?.trim()
      ? meta.change.diff
      : (this.expandedDiff ?? this.resolvedDiff ?? '');
  }

  private parsedCache?: {
    patch: string;
    value: ReturnType<typeof parseUnifiedDiff>;
  };

  @computed
  get parsed() {
    return this.file.meta.isDiffContentHidden ? null : this.parsedForComparison;
  }

  @computed
  get parsedForComparison() {
    const patch = this.availableDiff;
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
      this.expandedDiff === null &&
      this.resolvedDiff === null
    );
  }

  @computed
  get copyLabel(): 'diff.copyContents' | 'diff.copyPatch' | undefined {
    if (this.file.meta.isImage) return undefined;
    if (this.file.meta.isManualPatch)
      return this.availableDiff.trim() ? 'diff.copyPatch' : undefined;
    if (this.file.meta.canExpand) return 'diff.copyContents';
    return this.availableDiff.trim() ? 'diff.copyPatch' : undefined;
  }

  @actionBound
  async copyFileContent() {
    const { meta, parent } = this.file;
    if (this.copyLabel === 'diff.copyPatch') return this.availableDiff;
    if (!this.copyLabel || !parent.payload.loadFileContent || !meta.fileRef)
      throw new LocalizedError('diff.noDiffForThisFile');
    return parent.payload.loadFileContent(meta.filePath, meta.fileRef, true);
  }

  @actionBound
  async expandCollapsedFile(priority = false, { expandInline = true } = {}) {
    const { change } = this.file.meta;
    const { headRef, baseRef, loadFileContent, loadRequestedPatch } =
      this.file.parent.payload;
    const request = this.file.meta.isManualPatch && loadRequestedPatch;

    if (this.expansionBlocked || (change.too_large && !request)) {
      return;
    }

    if (change.diff?.trim()) {
      if (expandInline) {
        this.isFileExpanded = true;
        this.file.parent.invalidateSearch();
      }
      return;
    }

    if (!loadFileContent && !request) {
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
      const requested = request && (await request(change, signal));
      const patch = requested
        ? requested.patch
        : await reconstructFilePatch(
            change,
            baseRef,
            headRef,
            (path, ref) => loadFileContent!(path, ref, priority),
            signal,
          );

      if (signal.aborted) return;
      runInAction(() => {
        if (patch !== undefined) this.expandedDiff = patch;
        this.localPatch = !!requested && requested.local;
        if (expandInline) this.isFileExpanded = true;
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
      if (this.patchAbort?.signal === signal) this.patchAbort = undefined;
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

  @actionBound cancelExpansion() {
    this.patchAbort?.abort();
    this.patchAbort = undefined;
    this.isLoadingCollapsedExpand = false;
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
    this.cancelExpansion();
    this.isFileExpanded = shouldStartExpanded(this.file);
    this.isContentCollapsed = this.isInReviewedStack;
    this.expandedDiff = null;
    this.localPatch = false;
    this.collapsedExpandErrorValue = null;
    this.resolvedDiff = null;
    this.isLoadingCollapsedExpand = false;
    this.isResolvingDiff = false;
  }

  watchMissingPatch() {
    if (this.file.meta.isImage || this.file.change.diff?.trim()) return;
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
            this.file.parent.payload.headRef,
            this.file.parent.payload.baseRef,
            this.file.meta.isManualPatch,
          ] as const,
        () => {
          this.resetOnPathChange();
          this.file.expand.resetOnPathChange();
        },
        { equals: compareShallow },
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
            this.file.meta.isManualPatch ||
            this.file.meta.change.too_large ||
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
