import { describe, expect, it, vi } from 'vitest';
import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import type { AiReviewContext, GitHomeAiApi } from '@/shared/lib/ai/types';
import {
  type AiAnchor,
  aiReviewScope,
  aiThreadKey,
  createMergeRequestAiTarget,
  snapshotAiThread,
} from '../model/context';
import { writeAiHistory } from '../model/history';
import { AiReviewThreads } from './review-threads';
import {
  loadAiMergeRequestChat,
  loadAiReviewThreads,
  saveAiMergeRequestChat,
} from './storage';

const context: AiReviewContext = {
  workspace: {
    cacheScope: 'test account',
    repositoryUrl: 'https://git.example/group/app.git',
    revision: 'a'.repeat(40),
    credentials: { username: 'oauth2', token: 'never-persist-me' },
  },
  reviewUrl: 'https://git.example/group/app/-/merge_requests/9',
  title: 'Refactor client',
};
const change: ReviewFileChange = {
  old_path: 'client.ts',
  new_path: 'client.ts',
  diff: '@@ -1 +1 @@\n+const child = root.createScope();',
  new_file: false,
  deleted_file: false,
  renamed_file: false,
};
const anchor: AiAnchor = {
  startKey: 'client.ts:new:1',
  endKey: 'client.ts:new:1',
  start: '+1',
  end: '+1',
  snippet: '+1 +const child = root.createScope();',
};

function mockStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    key: (index) => [...values.keys()][index] ?? null,
    setItem: (key, value) => values.set(key, value),
    getItem: (key) => values.get(key) ?? null,
    removeItem: (key) => values.delete(key),
    clear: () => values.clear(),
  };
}

function mockApi(): GitHomeAiApi {
  return {
    status: vi.fn(),
    models: vi.fn(),
    getCleanupSettings: vi.fn(),
    setCleanupSettings: vi.fn(),
    run: vi.fn<GitHomeAiApi['run']>().mockResolvedValue({
      status: 'ok',
      threadId: 'native-id',
      text: 'Here is the answer.',
    }),
    cancel: vi.fn(),
    subscribe: vi.fn(() => vi.fn()),
  };
}

describe('AI review thread storage', () => {
  it('keeps the MR chat separate from diff threads, other reviews, and accounts', () => {
    const storage = mockStorage();
    const scope = aiReviewScope(context);
    const { snapshot } = createMergeRequestAiTarget({
      context,
      changes: [change],
      complete: true,
    });
    saveAiMergeRequestChat(
      scope,
      {
        id: 'chat',
        original: snapshot,
        latest: snapshot,
        history: {
          messages: [
            { id: 'message', question: 'Summary?', answer: 'Changes' },
          ],
        },
        updatedAt: 1,
      },
      storage,
    );
    expect(
      loadAiMergeRequestChat(scope, storage)?.history.messages,
    ).toHaveLength(1);
    expect(loadAiReviewThreads(scope, storage)).toEqual([]);
    expect(
      loadAiMergeRequestChat(
        aiReviewScope({ ...context, reviewUrl: `${context.reviewUrl}0` }),
        storage,
      ),
    ).toBeUndefined();
    expect(
      loadAiMergeRequestChat(
        aiReviewScope({
          ...context,
          workspace: { ...context.workspace, cacheScope: 'other account' },
        }),
        storage,
      ),
    ).toBeUndefined();
    expect(storage.getItem(storage.key(0)!)).not.toContain('never-persist-me');
  });

  it('reopens the same thread record from a different revision of the review', async () => {
    const storage = mockStorage();
    const scope = aiReviewScope(context);
    const api = mockApi();
    const store = new AiReviewThreads(scope, api, storage);
    const thread = store.ensure(context, change, anchor);
    await thread.submit(() => ({
      context,
      snapshot: snapshotAiThread(context, change, anchor),
    }));
    const next = {
      ...context,
      workspace: { ...context.workspace, revision: 'b'.repeat(40) },
    };
    const reopened = new AiReviewThreads(aiReviewScope(next), api, storage);
    expect(reopened.get(thread.id)?.history.messages[0].answer).toBe(
      'Here is the answer.',
    );
    expect(reopened.get(thread.id)?.record.latest.revision).toBe(
      'a'.repeat(40),
    );
    expect(storage.getItem(storage.key(0)!)).not.toContain('never-persist-me');
    expect(
      loadAiReviewThreads(
        aiReviewScope({
          ...context,
          workspace: { ...context.workspace, cacheScope: 'other account' },
        }),
        storage,
      ),
    ).toEqual([]);
  });

  it('recovers old histories and fills in the original snippet only at their original anchor', () => {
    const storage = mockStorage();
    const key = aiThreadKey(context, change, anchor);
    writeAiHistory(
      key,
      {
        threadId: 'v1-native',
        messages: [
          {
            id: 'message',
            question: 'What changed?',
            answer: 'The transport.',
          },
        ],
      },
      storage,
    );
    const scope = aiReviewScope(context);
    const api = mockApi();
    const store = new AiReviewThreads(scope, api, storage);
    expect([...store.threads.keys()]).toEqual([key]);
    expect(store.get(key)?.record.original).toMatchObject({
      legacy: true,
      anchor: { start: '+1', snippet: '' },
    });

    const hydrated = store.ensure(context, change, anchor);
    expect(hydrated.id).toBe(key);
    expect(hydrated.record.original.legacy).toBeUndefined();
    expect(hydrated.record.original.anchor?.snippet).toBe(anchor.snippet);
    const reopened = new AiReviewThreads(scope, api, storage);
    expect(reopened.threads.size).toBe(1);
    expect(reopened.get(key)?.history.messages[0].question).toBe(
      'What changed?',
    );
    expect(reopened.get(key)?.record.original.legacy).toBe(false);
  });
});
