import {
  actionBound,
  computed,
  type IObservableValue,
  observable,
  reaction,
} from '@xmob/core';
import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import { codexEnabledKey } from '@/shared/lib/ai/preferences';
import type { AiLatestReview } from '@/shared/lib/ai/review-snapshot';
import type { AiReviewContext } from '@/shared/lib/ai/types';
import {
  getDiffFileHeaderRowId,
  getDiffFileKey,
} from '@/shared/lib/diff/diff-search';
import { revealDiffFile } from '@/shared/lib/diff/navigation/scroll-to-diff-file';
import { getLineCommentInput } from '../../../model/file-git-diff/interaction/line-comment-input';
import type { GitDiffVM } from '../../../model/vm';
import { type AiAnchor, type AiThreadTarget, aiReviewKey } from '../context';
import {
  type AiReviewThreads,
  getAiReviewThreads,
} from '../store/review-threads';
import type { AiDiscussionThread } from '../thread';
import { locateReviewThread, resolveLatestAiTarget } from './target';

const openIds = new WeakMap<
  AiReviewThreads,
  IObservableValue<string | undefined>
>();

const sameAnchor = (left?: AiAnchor, right?: AiAnchor) =>
  left?.startKey === right?.startKey && left?.endKey === right?.endKey;

const sameFile = (a: ReviewFileChange, b: ReviewFileChange) =>
  a.old_path === b.old_path && a.new_path === b.new_path;

const sameForgeReview = (pinned: AiReviewContext, current: AiReviewContext) => {
  const a = pinned.forge;
  const b = current.forge;
  return Boolean(
    a &&
      b &&
      aiReviewKey(pinned) === aiReviewKey(current) &&
      a.connection.id === b.connection.id &&
      a.connection.provider === b.connection.provider &&
      a.connection.credentialsRevision === b.connection.credentialsRevision &&
      a.repository === b.repository &&
      a.projectId === b.projectId &&
      a.reviewNumber === b.reviewNumber,
  );
};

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

  @computed get busyFileThreads() {
    return new Set(
      [...this.locations].flatMap(([thread, { anchor, change }]) =>
        !anchor && thread.pending
          ? [getDiffFileKey(change.old_path, change.new_path)]
          : [],
      ),
    );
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
    const { canComment, validateAiComment } = this.diff.payload;
    const placement = this.placement;
    if (
      !canComment ||
      !validateAiComment ||
      !placement?.anchor ||
      !globalThis.window?.githomeAi?.finishReviewComment
    )
      return undefined;
    const { file, anchor } = placement;
    if (!file.rows.orderedLineKeys.includes(anchor.startKey)) return undefined;
    return {
      ...placement,
      anchor,
      validateAiComment,
    };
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

  async submit(thread: AiDiscussionThread) {
    const {
      loadLatestAiReview,
      readAiDiscussions,
      aiReview: context,
      changes,
    } = this.diff.payload;
    const activeAtSubmit = this.activeThread === thread;
    let verifiedLatest = false;
    const resolveTarget = async (signal: AbortSignal) => {
      let snapshot: AiLatestReview | undefined;
      if (loadLatestAiReview) {
        try {
          snapshot = await loadLatestAiReview(signal);
          verifiedLatest = true;
        } catch (error) {
          signal.throwIfAborted();
          if (!context) throw error;
        }
      }
      snapshot ??= context && {
        context,
        changes,
        complete: false,
        readDiscussions: readAiDiscussions,
      };
      if (!snapshot) throw new Error('The current review is unavailable');
      signal.throwIfAborted();
      return resolveLatestAiTarget(thread.record, snapshot);
    };

    const isCurrent = () => {
      const { aiReview, mergeRequestVersionId } = this.diff.payload;
      return Boolean(
        context &&
          aiReview &&
          mergeRequestVersionId == null &&
          aiReviewKey(context) === aiReviewKey(aiReview) &&
          (!context.forge || sameForgeReview(context, aiReview)),
      );
    };
    const canMutate = (target: AiThreadTarget) =>
      Boolean(
        activeAtSubmit &&
          verifiedLatest &&
          context &&
          isCurrent() &&
          aiReviewKey(context) === aiReviewKey(target.context) &&
          (!context.forge || sameForgeReview(context, target.context)),
      );

    const pinned = activeAtSubmit ? this.publishPlacement : undefined;
    const currentPlacement = () => {
      const placement = this.publishPlacement;
      if (
        pinned &&
        placement &&
        this.activeThread === thread &&
        isCurrent() &&
        sameFile(placement.change, pinned.change) &&
        sameAnchor(placement.anchor, pinned.anchor)
      )
        return placement;
      return undefined;
    };
    const controller = new AbortController();
    const mutationSignal = AbortSignal.any([
      controller.signal,
      this.diff.unmountSignal,
    ]);
    const stopWatching = reaction(
      isCurrent,
      (current) => {
        if (!current) controller.abort();
      },
      { signal: mutationSignal },
    );
    try {
      const pushed = await thread.submit(resolveTarget, {
        mutationSignal,
        authorizeEdit: canMutate,
        resolvePublisher: (target) => {
          if (
            !pinned ||
            !currentPlacement() ||
            !canMutate(target) ||
            target.snapshot.oldPath !== pinned.change.old_path ||
            target.snapshot.newPath !== pinned.change.new_path ||
            !sameAnchor(target.snapshot.anchor, pinned.anchor)
          )
            return undefined;

          return async (body, turnSignal) => {
            const signal = AbortSignal.any([turnSignal, mutationSignal]);
            if (signal.aborted || !currentPlacement()) return 'unavailable';
            try {
              if (!(await pinned.validateAiComment(signal)))
                return 'unavailable';
            } catch {
              return signal.aborted ? 'unavailable' : 'failed';
            }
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
            try {
              return (await file.comments.addComment(input, signal))
                ? 'published'
                : 'failed';
            } catch {
              return 'failed';
            }
          };
        },
      });
      if (pushed && !mutationSignal.aborted) {
        await loadLatestAiReview?.(mutationSignal).catch(() => undefined);
      }
    } finally {
      stopWatching();
      controller.abort();
    }
  }
}
