import {
  actionBound,
  computed,
  type IObservableValue,
  observable,
  reaction,
} from 'mobx';
import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import { codexEnabledKey } from '@/shared/lib/ai/preferences';
import {
  getDiffFileHeaderRowId,
  getDiffFileKey,
} from '@/shared/lib/diff/diff-search';
import { revealDiffFile } from '@/shared/lib/diff/navigation/scroll-to-diff-file';
import { getLineCommentInput } from '../../model/file-git-diff/interaction/line-comment-input';
import type { GitDiffVM } from '../../model/git-diff-vm';
import { type AiAnchor, aiReviewKey } from '../model/context';
import type { AiCommentPublisher, AiDiscussionThread } from '../model/thread';
import {
  type AiReviewThreads,
  getAiReviewThreads,
} from '../store/review-threads';
import { locateReviewThread, resolveLatestAiTarget } from './target';

const openIds = new WeakMap<
  AiReviewThreads,
  IObservableValue<string | undefined>
>();

const sameAnchor = (left?: AiAnchor, right?: AiAnchor) =>
  left?.startKey === right?.startKey && left?.endKey === right?.endKey;

const sameFile = (a: ReviewFileChange, b: ReviewFileChange) =>
  a.old_path === b.old_path && a.new_path === b.new_path;

export class ReviewAiDiscussions {
  constructor(private readonly diff: GitDiffVM) {}

  @computed get store() {
    const context = this.diff.payload.aiReview;
    const api = globalThis.window?.githomeAi;
    return context && api && codexEnabledKey.value
      ? getAiReviewThreads(context, api)
      : undefined;
  }

  private get selection() {
    const store = this.store;
    if (!store) return undefined;
    let selection = openIds.get(store);
    if (!selection) {
      selection = observable.box<string | undefined>(undefined);
      openIds.set(store, selection);
    }
    return selection;
  }

  @computed get activeThread() {
    const id = this.selection?.get();
    return id ? this.store?.get(id) : undefined;
  }

  @computed get threads() {
    return [...(this.store?.threads.values() ?? [])]
      .filter(
        (thread) =>
          thread === this.activeThread ||
          thread.pending ||
          thread.history.messages.length,
      )
      .sort((a, b) => b.record.updatedAt - a.record.updatedAt);
  }

  @computed private get locations() {
    const { aiReview: context, changes } = this.diff.payload;
    const locations = new Map<
      AiDiscussionThread,
      NonNullable<ReturnType<typeof locateReviewThread>>
    >();
    if (context) {
      for (const thread of this.store?.threads.values() ?? []) {
        const location = locateReviewThread(thread.record, {
          context,
          changes,
        });
        if (location) locations.set(thread, location);
      }
    }
    return locations;
  }

  @computed get lineThreadsByFile() {
    const files = new Map<string, Map<string, AiDiscussionThread>>();
    for (const [thread, { anchor, change }] of this.locations) {
      if (!anchor) continue;
      const key = getDiffFileKey(change.old_path, change.new_path);
      let lines = files.get(key);
      if (!lines) {
        lines = new Map();
        files.set(key, lines);
      }
      const existing = lines.get(anchor.endKey);
      if (!existing || thread.record.updatedAt >= existing.record.updatedAt) {
        lines.set(anchor.endKey, thread);
      }
    }
    return files;
  }

  @computed get placement() {
    const { hiddenFileKeys } = this.diff.payload;
    const thread = this.activeThread;
    const location = thread && this.locations.get(thread);
    if (!location) return undefined;
    const file = this.diff.filesGitDiffs.find((file) =>
      sameFile(file.change, location.change),
    );
    if (!file || hiddenFileKeys?.has(file.fileKey)) return undefined;
    if (
      location.anchor &&
      !file.rows.orderedLineKeys.includes(location.anchor.endKey)
    )
      return undefined;
    return { ...location, file };
  }

  @computed get detachedThread() {
    return this.placement ? undefined : this.activeThread;
  }

  @computed private get publishPlacement() {
    const { canComment, validateAiComment, aiReview } = this.diff.payload;
    const placement = this.placement;
    if (
      !canComment ||
      !validateAiComment ||
      !aiReview ||
      !placement?.anchor ||
      !globalThis.window?.githomeAi?.finishReviewComment
    )
      return undefined;
    const { file, anchor } = placement;
    if (!file.rows.orderedLineKeys.includes(anchor.startKey)) return undefined;
    return { ...placement, anchor, reviewKey: aiReviewKey(aiReview), validateAiComment };
  }

  @computed get canPublishLineComment() {
    return Boolean(this.publishPlacement);
  }

  @actionBound close() {
    this.selection?.set(undefined);
  }

  @actionBound open(id: string) {
    if (!this.store?.get(id)) return;
    this.selection?.set(id);
    const placement = this.placement;
    if (!placement) return;
    const { anchor, file } = placement;
    if (anchor) {
      revealDiffFile(file.fileKey);
      const row = file.rows.baseVirtualRows.find(
        (candidate) =>
          candidate.type === 'line' && candidate.lineKey === anchor.endKey,
      );
      if (row)
        file.navigation.scrollToSearchRow(row.id, this.diff.unmountSignal);
    } else {
      file.navigation.scrollToSearchRow(
        getDiffFileHeaderRowId(file.fileKey),
        this.diff.unmountSignal,
      );
    }
  }

  @actionBound toggle(change: ReviewFileChange, anchor?: AiAnchor) {
    const context = this.diff.payload.aiReview;
    const store = this.store;
    if (!context || !store) return;
    const existing = this.threads.find((thread) => {
      const location = this.locations.get(thread);
      return (
        location &&
        sameFile(location.change, change) &&
        sameAnchor(location.anchor, anchor)
      );
    });
    const thread = existing?.record.original.legacy
      ? store.ensure(context, change, anchor)
      : (existing ?? store.ensure(context, change, anchor));
    this.toggleThread(thread);
  }

  @actionBound toggleThread(thread: AiDiscussionThread) {
    this.selection?.set(this.activeThread === thread ? undefined : thread.id);
  }

  async submit(thread: AiDiscussionThread, publishComment = false) {
    const {
      loadLatestAiReview,
      aiReview: context,
      changes,
    } = this.diff.payload;
    const resolveTarget = async (signal: AbortSignal) => {
      const snapshot = loadLatestAiReview
        ? await loadLatestAiReview(signal)
        : context
          ? { context, changes, complete: false }
          : undefined;
      if (!snapshot) throw new Error('The current review is unavailable');
      signal.throwIfAborted();
      return resolveLatestAiTarget(thread.record, snapshot);
    };
    if (!publishComment) return thread.submit(resolveTarget);

    const pinned = this.activeThread === thread ? this.publishPlacement : undefined;
    const currentPlacement = () => {
      const placement = this.publishPlacement;
      if (
        pinned &&
        placement &&
        this.activeThread === thread &&
        placement.reviewKey === pinned.reviewKey &&
        sameFile(placement.change, pinned.change) &&
        sameAnchor(placement.anchor, pinned.anchor)
      )
        return placement;
      return undefined;
    };
    const controller = new AbortController();
    const stopWatching = reaction(
      () => Boolean(currentPlacement()),
      (current) => {
        if (!current) controller.abort();
      },
      { signal: this.diff.unmountSignal },
    );
    try {
      await thread.submit(resolveTarget, (target): AiCommentPublisher | undefined => {
        if (
          !pinned ||
          !currentPlacement() ||
          controller.signal.aborted ||
          this.diff.unmountSignal.aborted ||
          aiReviewKey(target.context) !== pinned.reviewKey ||
          target.snapshot.oldPath !== pinned.change.old_path ||
          target.snapshot.newPath !== pinned.change.new_path ||
          !sameAnchor(target.snapshot.anchor, pinned.anchor)
        )
          return undefined;

        return async (body, turnSignal) => {
          const signal = AbortSignal.any([
            turnSignal,
            controller.signal,
            this.diff.unmountSignal,
          ]);
          if (
            signal.aborted ||
            !currentPlacement() ||
            !(await pinned.validateAiComment(signal))
          )
            return 'unavailable';
          const placement = currentPlacement();
          if (signal.aborted || !placement) return 'unavailable';
          const { file, anchor, change } = placement;
          const input = getLineCommentInput(
            change,
            file.rows.baseVirtualRows,
            file.rows.orderedLineKeys,
            anchor,
            body,
          );
          if (!input) return 'unavailable';
          const posted = await file.comments.addComment(input, signal);
          return posted ? 'published' : signal.aborted ? 'unavailable' : 'failed';
        };
      });
    } finally {
      stopWatching();
      controller.abort();
    }
  }
}
