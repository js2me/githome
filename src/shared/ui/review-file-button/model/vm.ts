import {
  actionBound,
  compareShallow,
  computed,
  observableRef,
  reaction,
  runInAction,
} from '@xmob/core';
import type { GitLabMergeRequestChangeDC } from '@/shared/api/gitlab';
import { getReviewedFilePath } from '@/shared/lib/reviewed-files/fingerprint';
import type { ReviewedFile } from '@/shared/lib/reviewed-files/note';
import type { OnReviewedChange } from '@/shared/ui/git-diff/model/vm';

export interface ReviewedFiles {
  readonly files: ReadonlyMap<string, ReviewedFile>;
  readonly syncSignal?: AbortSignal;
  readonly isReady: boolean;
  pendingStatus(
    path: string,
    head: string,
    base: string | null,
  ): boolean | undefined;
  fingerprint(
    change: GitLabMergeRequestChangeDC,
    head: string,
    base: string | null,
    signal: AbortSignal,
  ): Promise<string>;
  setReviewed(
    change: GitLabMergeRequestChangeDC,
    head: string,
    base: string | null,
    reviewed: boolean,
    knownFingerprint?: string,
  ): void;
}

export interface FileReviewContext {
  store: ReviewedFiles;
  head: string;
  base: string | null;
}

interface ReviewFileStatePayload {
  review: ReviewedFiles;
  change: GitLabMergeRequestChangeDC;
  head: string;
  base: string | null;
  onReviewedChange: OnReviewedChange;
}

export class FileReviewState {
  private readonly disposers: (() => void)[] = [];

  constructor(
    private readonly getPayload: () => ReviewFileStatePayload | undefined,
  ) {
    this.watch();
  }

  private get payload() {
    return this.getPayload();
  }
  @observableRef private accessor fingerprint: string | null | undefined =
    undefined;
  private verification?: AbortController;

  @computed
  private get path() {
    return this.payload ? getReviewedFilePath(this.payload.change) : null;
  }

  @computed
  private get saved() {
    return this.path === null
      ? undefined
      : this.payload?.review.files.get(this.path);
  }

  @computed
  get checked() {
    return (
      this.pending ??
      Boolean(this.saved && this.saved.fingerprint === this.fingerprint)
    );
  }

  @computed
  get verifying() {
    return Boolean(
      this.pending === undefined &&
        this.payload?.head &&
        this.saved &&
        this.fingerprint === undefined,
    );
  }

  @computed
  private get pending() {
    const payload = this.payload;
    if (!payload || this.path === null) return undefined;
    return payload.review.pendingStatus(this.path, payload.head, payload.base);
  }

  @computed
  get saving() {
    return this.pending !== undefined;
  }

  @computed
  get disabled() {
    const payload = this.payload;
    return !payload?.head || !payload.review.isReady || this.verifying;
  }

  private watch() {
    this.disposers.push(
      reaction(
        () => {
          if (!this.payload) return undefined;
          const { review, change, head, base } = this.payload;
          return [review, change, head, base, Boolean(this.saved)] as const;
        },
        (input, previous) => {
          this.verification?.abort();
          if (!input) return;
          const [review, change, head, base, saved] = input;
          if (
            !previous ||
            previous[0] !== review ||
            previous[1] !== change ||
            previous[2] !== head ||
            previous[3] !== base
          ) {
            this.fingerprint = undefined;
          }

          if (!head || !saved || this.fingerprint !== undefined) return;
          const controller = new AbortController();
          this.verification = controller;
          const complete = (value: string | null) => {
            if (!controller.signal.aborted) {
              runInAction(() => {
                this.fingerprint = value;
              });
            }
          };
          void review
            .fingerprint(change, head, base, controller.signal)
            .then(complete, () => complete(null));
        },
        {
          equals: compareShallow,
          fireImmediately: true,
        },
      ),
    );
    this.disposers.push(
      reaction(
        // An explicit unmark suppresses auto-review even if already unchecked.
        () =>
          [
            this.verifying ? null : this.checked,
            this.pending === false,
          ] as const,
        ([reviewed, unmarking]) => {
          if (reviewed !== null)
            this.payload?.onReviewedChange(reviewed, unmarking);
        },
        { equals: compareShallow, fireImmediately: true },
      ),
    );
  }

  dispose() {
    for (const dispose of this.disposers) dispose();
    this.verification?.abort();
  }

  @actionBound autoMark() {
    if (!this.payload || this.disabled || this.checked || this.saving)
      return false;
    const { review, change, head, base } = this.payload;
    review.setReviewed(change, head, base, true, this.fingerprint ?? undefined);
    return true;
  }

  @actionBound
  toggle() {
    if (!this.payload) return;
    const { review, change, head, base, onReviewedChange } = this.payload;
    const reviewed = !this.checked;
    review.setReviewed(
      change,
      head,
      base,
      reviewed,
      this.fingerprint ?? undefined,
    );
    if (reviewed === this.checked) onReviewedChange(reviewed, true);
  }
}
