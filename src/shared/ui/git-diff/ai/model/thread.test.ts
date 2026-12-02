import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import { getCodexSelection } from '@/shared/lib/ai/preferences';
import type {
  AiReviewContext,
  AiTurnEvent,
  GitHomeAiApi,
} from '@/shared/lib/ai/types';
import { type AiAnchor, aiThreadKey, serializeAiContext } from './context';
import { AiDiscussionThread } from './thread';

vi.mock('@/shared/lib/ai/preferences', () => ({
  getCodexSelection: vi.fn(() => ({})),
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

afterEach(() => vi.unstubAllGlobals());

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
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    });
    let emit: ((update: AiTurnEvent) => void) | undefined;
    const unsubscribe = vi.fn();
    const subscribe = vi.fn((listener: (update: AiTurnEvent) => void) => {
      emit = listener;
      return unsubscribe;
    });
    const run = vi.fn<GitHomeAiApi['run']>(async ({ requestId }) => {
      emit?.({ type: 'running', requestId });
      emit?.({ type: 'delta', requestId, delta: 'It is used in client.ts.' });
      return {
        status: 'ok',
        threadId: 'thread-123',
        text: 'It is used in client.ts.',
      };
    });
    const api: GitHomeAiApi = {
      status: vi.fn(),
      models: vi.fn(),
      getCleanupSettings: vi.fn(),
      setCleanupSettings: vi.fn(),
      run,
      cancel: vi.fn(),
      subscribe,
    };
    const key = aiThreadKey(review, change, anchor);
    const input = serializeAiContext(review, change, anchor);
    const original = new AiDiscussionThread(key, anchor, review, input, api);
    original.setDraft('Why is this needed?');
    const first = original.submit();
    expect(original.answer).toBe('It is used in client.ts.');
    await first;
    expect(original.pending).toBeNull();
    expect(run.mock.calls[0][0]).toMatchObject({
      task: 'discuss',
      model: 'review-model',
      effort: 'high',
    });
    expect(unsubscribe).toHaveBeenCalledTimes(1);

    const reopened = new AiDiscussionThread(key, anchor, review, input, api);
    expect(reopened.history.messages.at(0)?.question).toBe(
      'Why is this needed?',
    );
    reopened.setDraft('Where is it tested?');
    await reopened.submit();
    expect(run.mock.calls.at(-1)?.[0]).toMatchObject({
      threadId: 'thread-123',
      question: 'Where is it tested?',
      task: 'search',
      model: 'search-model',
      effort: 'low',
    });
    expect(reopened.history.messages).toHaveLength(2);
    reopened.setDraft('Why does this test use a child client?');
    await reopened.submit();
    expect(run.mock.calls.at(-1)?.[0]).toMatchObject({
      threadId: 'thread-123',
      task: 'discuss',
      model: 'review-model',
      effort: 'high',
    });
  });
});
