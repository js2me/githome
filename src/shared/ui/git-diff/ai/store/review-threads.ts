import { actionBound, observable } from 'mobx';
import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import type { AiReviewContext, GitHomeAiApi } from '@/shared/lib/ai/types';
import {
  type AiAnchor,
  aiReviewScope,
  isSameAiAttachment,
  snapshotAiThread,
} from '../model/context';
import type { AiThreadRecord } from '../model/history';
import { AiDiscussionThread } from '../model/thread';
import { loadAiReviewThreads, saveAiReviewThreads } from './storage';

export class AiReviewThreads {
  readonly threads = observable.map<string, AiDiscussionThread>(undefined, {
    deep: false,
  });

  constructor(
    readonly scope: string,
    private readonly api: GitHomeAiApi,
    private readonly storage?: Storage,
  ) {
    for (const record of loadAiReviewThreads(scope, storage)) this.add(record);
  }

  get(id: string) {
    return this.threads.get(id);
  }

  @actionBound ensure(
    context: AiReviewContext,
    change: ReviewFileChange,
    anchor?: AiAnchor,
  ) {
    const snapshot = snapshotAiThread(context, change, anchor);
    for (const thread of this.threads.values()) {
      const record = thread.record;
      const origin = isSameAiAttachment(record.original, snapshot);
      const attached = isSameAiAttachment(
        record.lastAttached ?? record.original,
        snapshot,
      );
      if (!origin && !attached) continue;
      const latest = isSameAiAttachment(record.latest, snapshot);
      if (origin && record.original.legacy) {
        thread.updateRecord({
          ...record,
          original: snapshot,
          latest: latest ? snapshot : record.latest,
          lastAttached: latest ? snapshot : record.lastAttached,
        });
      }
      return thread;
    }
    return this.add({
      id: crypto.randomUUID(),
      original: snapshot,
      latest: snapshot,
      lastAttached: snapshot,
      history: { messages: [] },
      updatedAt: Date.now(),
    });
  }

  @actionBound private add(record: AiThreadRecord) {
    const thread = new AiDiscussionThread(record, this.api, this.persist);
    this.threads.set(record.id, thread);
    return thread;
  }

  private readonly persist = () => {
    saveAiReviewThreads(
      this.scope,
      [...this.threads.values()].map(({ record }) => record),
      this.storage,
    );
  };
}

// Keep the same optimistic thread when the displayed diff remounts after a push.
const reviews = new WeakMap<GitHomeAiApi, Map<string, AiReviewThreads>>();

export function getAiReviewThreads(
  context: AiReviewContext,
  api: GitHomeAiApi,
) {
  let cache = reviews.get(api);
  if (!cache) {
    cache = new Map();
    reviews.set(api, cache);
  }
  const scope = aiReviewScope(context);
  let store = cache.get(scope);
  if (!store) {
    store = new AiReviewThreads(scope, api);
    cache.set(scope, store);
  }
  return store;
}
