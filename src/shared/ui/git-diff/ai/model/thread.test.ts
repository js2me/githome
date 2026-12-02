import { describe, expect, it, vi } from 'vitest';
import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import {
  getCodexSelection,
  getCodexSystemPrompt,
} from '@/shared/lib/ai/preferences';
import type {
  AiReviewContext,
  AiTurnEvent,
  GitHomeAiApi,
} from '@/shared/lib/ai/types';
import { setLanguage } from '@/shared/lib/i18n';
import {
  type AiAnchor,
  type AiThreadTarget,
  aiReviewScope,
  aiThreadKey,
  serializeAiContext,
  snapshotAiThread,
} from './context';
import type { AiThreadRecord } from './history';
import { AiDiscussionThread } from './thread';

vi.mock('@/shared/lib/ai/preferences', () => ({
  getCodexSelection: vi.fn(() => ({})),
  getCodexSystemPrompt: vi.fn(() => 'Answer more simply and concisely'),
}));

const review: AiReviewContext = {
  workspace: {
    repositoryUrl: 'https://gitlab.test/group/project.git',
    revision: 'a'.repeat(40),
    cacheScope: 'connection-id',
    credentials: {
      username: 'oauth2',
      token: 'never-part-of-the-agent-prompt',
    },
  },
  reviewUrl: 'https://gitlab.test/group/project/-/merge_requests/3',
  title: 'Use scopes',
  description: 'Use one child client per application.',
};
const change: ReviewFileChange = {
  old_path: 'client.ts',
  new_path: 'client.ts',
  diff: '@@ -1 +1 @@\n-export const client = root;\n+export const client = root.createScope();',
  new_file: false,
  deleted_file: false,
  renamed_file: false,
};
const anchor: AiAnchor = {
  startKey: 'line2',
  endKey: 'line2',
  start: '+2',
  end: '+2',
  snippet: '+2 +createScope()',
};

const snapshot = snapshotAiThread(review, change, anchor);
const initialTarget: AiThreadTarget = { context: review, snapshot };
const targetAt = (revision: string, baseRevision?: string): AiThreadTarget => {
  const context: AiReviewContext = {
    ...review,
    baseRevision,
    workspace: { ...review.workspace, revision },
  };
  return { context, snapshot: snapshotAiThread(context, change, anchor) };
};
const makeRecord = (): AiThreadRecord => ({
  id: 'logical-thread',
  original: snapshot,
  latest: snapshot,
  history: { messages: [] },
  updatedAt: 0,
});
const makeApi = (run = vi.fn<GitHomeAiApi['run']>()) => ({
  status: vi.fn(),
  models: vi.fn(),
  getCleanupSettings: vi.fn(),
  setCleanupSettings: vi.fn(),
  run,
  cancel: vi.fn(),
  subscribe: vi.fn(() => vi.fn()),
});

describe('private AI discussions', () => {
  it('scopes history to a connection, revision, and exact anchor', () => {
    expect(aiThreadKey(review, change, anchor)).not.toBe(
      aiThreadKey(review, change),
    );
    expect(aiThreadKey(review, change, anchor)).not.toBe(
      aiThreadKey(
        {
          ...review,
          workspace: { ...review.workspace, revision: 'b'.repeat(40) },
        },
        change,
        anchor,
      ),
    );
    expect(aiReviewScope(review)).toBe(
      aiReviewScope(targetAt('b'.repeat(40)).context),
    );
    expect(aiThreadKey(review, change, anchor)).not.toContain(
      review.workspace.credentials?.token,
    );
  });

  it('gives Codex the selected change, not authentication or a huge unrelated patch', () => {
    const input = serializeAiContext(review, change, anchor);
    expect(JSON.parse(input)).toMatchObject({
      selectedLines: ['+2', '+2'],
      diff: anchor.snippet,
    });
    expect(input).not.toContain(review.workspace.credentials?.token);
    const large = serializeAiContext(review, {
      ...change,
      diff: '\\'.repeat(500_000),
    });
    expect(large.length).toBeLessThanOrEqual(96_000);
    expect(JSON.parse(large).diffTruncated).toBe(true);
  });

  it('streams and continues the same thread choosing the profile from each question', async () => {
    vi.mocked(getCodexSelection).mockImplementation((task) =>
      task === 'search'
        ? { model: 'search-model', effort: 'low' }
        : { model: 'review-model', effort: 'high' },
    );
    let emit: ((update: AiTurnEvent) => void) | undefined;
    const unsubscribe = vi.fn();
    const subscribe = vi.fn((listener: (update: AiTurnEvent) => void) => {
      emit = listener;
      return unsubscribe;
    });
    const { promise: started, resolve: markStarted } =
      Promise.withResolvers<void>();
    const { promise: finished, resolve: finish } =
      Promise.withResolvers<void>();
    const run = vi.fn<GitHomeAiApi['run']>(async ({ requestId }) => {
      emit?.({ type: 'running', requestId });
      emit?.({ type: 'delta', requestId, delta: 'It is used in client.ts.' });
      markStarted();
      await finished;
      return {
        status: 'ok',
        threadId: 'thread-123',
        text: 'It is used in client.ts.',
      };
    });
    const api = { ...makeApi(run), subscribe };
    const save = vi.fn();
    const original = new AiDiscussionThread(makeRecord(), api, save);
    original.setDraft('Why is this needed?');
    const first = original.submit(() => initialTarget);
    await started;
    expect(original.answer).toBe('It is used in client.ts.');
    finish();
    await first;
    expect(original.pending).toBeNull();
    expect(run.mock.calls[0][0]).toMatchObject({
      task: 'discuss',
      model: 'review-model',
      effort: 'high',
    });
    expect(unsubscribe).toHaveBeenCalledTimes(1);

    const reopened = new AiDiscussionThread(save.mock.calls[0][0], api, save);
    expect(reopened.history.messages.at(0)?.question).toBe(
      'Why is this needed?',
    );
    reopened.setDraft('Where is it tested?');
    await reopened.submit(() => initialTarget);
    expect(run.mock.calls.at(-1)?.[0]).toMatchObject({
      threadId: 'thread-123',
      question: 'Where is it tested?',
      task: 'search',
      model: 'search-model',
      effort: 'low',
    });
    expect(reopened.history.messages).toHaveLength(2);
    reopened.setDraft('Why does this test use a child client?');
    await reopened.submit(() => initialTarget);
    expect(run.mock.calls.at(-1)?.[0]).toMatchObject({
      threadId: 'thread-123',
      task: 'discuss',
      model: 'review-model',
      effort: 'high',
    });
  });

  it('applies changed instructions or language without losing the discussion', async () => {
    const api = makeApi(
      vi.fn<GitHomeAiApi['run']>().mockResolvedValue({
        status: 'ok',
        text: 'Because clients need scopes.',
        threadId: 'native-thread',
      }),
    );
    const thread = new AiDiscussionThread(makeRecord(), api, vi.fn());
    try {
      setLanguage('ru');
      thread.setDraft('Why is this needed?');
      await thread.submit(() => initialTarget);
      expect(api.run.mock.calls[0][0]).toMatchObject({
        language: 'ru',
        systemPrompt: 'Answer more simply and concisely',
      });

      vi.mocked(getCodexSystemPrompt).mockReturnValueOnce('Use one paragraph.');
      thread.setDraft('Can you explain more?');
      await thread.submit(() => initialTarget);
      const second = api.run.mock.calls[1][0];
      expect(second.threadId).toBeUndefined();
      expect(second.systemPrompt).toBe('Use one paragraph.');
      expect(JSON.parse(second.context).conversationHistory).toHaveLength(1);

      setLanguage('fr');
      vi.mocked(getCodexSystemPrompt).mockReturnValueOnce('Use one paragraph.');
      thread.setDraft('What about tests?');
      await thread.submit(() => initialTarget);
      const third = api.run.mock.calls[2][0];
      expect(third.threadId).toBeUndefined();
      expect(third.language).toBe('fr');
      expect(JSON.parse(third.context).conversationHistory).toHaveLength(2);
      expect(thread.history.messages).toHaveLength(3);
    } finally {
      setLanguage('en');
    }
  });

  it('uses a new native session and carries both revisions and UI history across changes', async () => {
    const api = makeApi(
      vi.fn<GitHomeAiApi['run']>().mockResolvedValue({
        status: 'ok',
        text: 'An answer in the latest tree.',
        threadId: 'new-native-id',
      }),
    );
    const thread = new AiDiscussionThread(
      {
        ...makeRecord(),
        history: {
          threadId: 'old-native-id',
          messages: [
            {
              id: 'q1',
              question: 'Why is this needed?',
              answer: 'Because clients need scopes.',
            },
          ],
        },
      },
      api,
      vi.fn(),
    );
    const next = targetAt('b'.repeat(40), 'c'.repeat(40));
    next.snapshot = {
      ...next.snapshot,
      anchor: undefined,
      diff: '',
      newPath: 'renamed.ts',
    };
    next.status = 'outsideDiff';
    next.note =
      'The fragment is present in the file but not in the current diff.';
    thread.setDraft('Is this still needed?');
    await thread.submit(() => next);

    const payload = api.run.mock.calls[0][0];
    expect(payload.threadId).toBeUndefined();
    expect(payload.workspace.revision).toBe('b'.repeat(40));
    expect(JSON.parse(payload.context)).toMatchObject({
      checkedOutCommit: 'b'.repeat(40),
      previousReviewContext: {
        checkedOutCommit: 'a'.repeat(40),
        diff: anchor.snippet,
      },
      fragmentStatus: 'outsideDiff',
      fragmentNote: next.note,
      conversationHistory: [
        {
          question: 'Why is this needed?',
          answer: 'Because clients need scopes.',
        },
      ],
    });
    expect(payload.context).not.toContain(review.workspace.credentials?.token);
    expect(thread.history.messages).toHaveLength(2);
    expect(thread.record.lastAttached).toEqual(snapshot);
    expect(thread.status).toBe('outsideDiff');

    thread.setDraft('Why?');
    await thread.submit(() => next);
    expect(api.run.mock.calls[1][0].threadId).toBe('new-native-id');

    thread.setDraft('And after rebasing?');
    await thread.submit(() => targetAt('b'.repeat(40), 'd'.repeat(40)));
    expect(api.run.mock.calls[2][0].threadId).toBeUndefined();
  });

  it('aborts the latest revision check without starting a Codex session', async () => {
    const api = makeApi();
    const thread = new AiDiscussionThread(makeRecord(), api, vi.fn());
    let signal: AbortSignal | undefined;
    const { promise, resolve } = Promise.withResolvers<AiThreadTarget>();
    const pending = thread.submit((requestSignal) => {
      signal = requestSignal;
      return promise;
    });
    expect(thread.pending?.phase).toBe('preparing');
    thread.cancel();
    expect(signal?.aborted).toBe(true);
    expect(thread.pending).toBeNull();
    resolve(initialTarget);
    await pending;
    expect(api.run).not.toHaveBeenCalled();
  });

  it('reports latest revision check failures without sending stale context', async () => {
    const api = makeApi();
    const thread = new AiDiscussionThread(makeRecord(), api, vi.fn());
    await thread.submit(async () => {
      throw new Error('Network error fetching latest MR');
    });
    expect(thread.error).toBe('revision');
    expect(api.run).not.toHaveBeenCalled();
  });
});
