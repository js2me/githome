import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { ReviewActivity, ReviewedFile } from '../note';
import { type ReviewProgress, writeLocalReview } from './local';

type Change = {
  head: string;
  base: string | null;
  reviewed: boolean;
  file: Promise<ReviewedFile | null>;
};
type Target = {
  scope: string;
  initial: ReviewProgress | undefined;
  registered: () => boolean;
};

// Fingerprints may finish after a tab has closed or another account has been
// selected. Keep the original destination and let the last click win.
export class LocalReviewWrites {
  private readonly pending = observable.map<string, Change>(undefined, {
    deep: false,
  });
  @observableRef accessor failure: {
    scope: string;
    path: string;
    message: string;
  } | null = null;

  getPending(scope: string, path: string) {
    return this.pending.get(JSON.stringify([scope, path]));
  }

  @actionBound saveActivity(target: Target, activity: ReviewActivity) {
    this.persist(target, { activity });
  }

  @actionBound async enqueue(target: Target, path: string, change: Change) {
    const key = JSON.stringify([target.scope, path]);
    this.pending.set(key, change);
    try {
      const file = await change.file;
      runInAction(() => {
        if (this.pending.get(key) !== change) return;
        this.persist(target, { path, file });
        this.pending.delete(key);
      });
    } catch {
      runInAction(() => {
        if (this.pending.get(key) !== change) return;
        this.pending.delete(key);
        if (target.registered())
          this.failure = {
            scope: target.scope,
            path,
            message: new LocalizedError('review.fileVersionIsUnavailable')
              .message,
          };
      });
    }
  }

  private persist(
    target: Target,
    update: Parameters<typeof writeLocalReview>[2],
  ) {
    if (!target.registered()) return;
    const { scope, initial } = target;
    try {
      writeLocalReview(scope, initial, update);
      if (this.failure?.scope === scope) this.failure = null;
    } catch {
      this.failure = {
        scope,
        path: 'path' in update ? update.path : '',
        message: new LocalizedError('reviewPrivacy.notSaved').message,
      };
    }
  }
}
