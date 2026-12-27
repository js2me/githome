import { observable, runInAction } from '@xmob/core';
import type { ViewModelStore } from 'mobx-view-model';
import { ViewModelsProvider } from 'mobx-view-model-solid';
import { createComponent } from 'solid-js';
import { renderToString } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VMStore } from '@/app/model/vm-store';
import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import type {
  AiReviewContext,
  AiTurnEvent,
  AiTurnRequest,
  GitHomeAiApi,
} from '@/shared/lib/ai/types';
import type { VirtualDiffRow } from '@/shared/lib/diff/build-diff-virtual-rows';
import type { Globals } from '@/shared/model/globals';
import type { GitDiffProps, GitDiffVM } from '../../../model/vm';
import { DiffAiThread } from '../../ui/components/thread';
import type { AiAnchor } from '../context';
import { ReviewAiDiscussions } from './discussions';

vi.mock('@/shared/lib/ai/preferences', () => ({
  codexEnabledKey: { value: true },
  getCodexSelection: () => ({}),
  getCodexSystemPrompt: () => '',
}));

const context: AiReviewContext = {
  workspace: {
    cacheScope: 'connection',
    revision: 'a'.repeat(40),
    repositoryUrl: 'https://gitlab.test/group/project.git',
  },
  title: 'Review scopes',
  reviewUrl: 'https://gitlab.test/group/project/-/merge_requests/3',
};
const forgeReview: AiReviewContext = {
  ...context,
  workspace: {
    ...context.workspace,
    push: { repositoryUrl: context.workspace.repositoryUrl, branch: 'feature' },
  },
  forge: {
    connection: {
      id: 'connection',
      gitlabUrl: 'https://gitlab.test',
      gitToken: 'not-part-of-the-model-context',
      credentialsRevision: 'v1',
    },
    repository: 'group/project',
    projectId: 42,
    reviewNumber: 3,
  },
};
const change: ReviewFileChange = {
  old_path: 'old.ts',
  new_path: 'new.ts',
  diff: '@@ -4 +5 @@\n-const old = true;\n+const changed = true;',
  deleted_file: false,
  new_file: false,
  renamed_file: true,
};
const anchor: AiAnchor = {
  startKey: 'old-4',
  endKey: 'new-5',
  start: '−4',
  end: '+5',
  snippet: '−4 -const old = true;\n+5 +const changed = true;',
};
const baseVirtualRows: VirtualDiffRow[] = [
  {
    type: 'line',
    line: {
      oldLine: 4,
      newLine: null,
      type: 'delete',
      text: 'const old = true;',
    },
    lineKey: anchor.startKey,
    prefix: '-',
    pairedLine: null,
    id: '4',
    estimatedHeight: 18,
    threads: [],
    threadsCount: 0,
  },
  {
    type: 'line',
    line: {
      oldLine: null,
      newLine: 5,
      type: 'add',
      text: 'const changed = true;',
    },
    lineKey: anchor.endKey,
    prefix: '+',
    pairedLine: null,
    id: '5',
    estimatedHeight: 18,
    threads: [],
    threadsCount: 0,
  },
];

const latest = (aiReview: AiReviewContext) => async () => ({
  context: aiReview,
  changes: [change],
  complete: true,
});
const activeReview = {
  aiReview: forgeReview,
  loadLatestAiReview: latest(forgeReview),
};

const setup = (
  overrides: Partial<
    Pick<
      GitDiffProps,
      | 'aiReview'
      | 'loadLatestAiReview'
      | 'readAiDiscussions'
      | 'mergeRequestVersionId'
      | 'hiddenFileKeys'
    >
  > = {},
  pushed = false,
) => {
  const { promise: started, resolve: start } =
    Promise.withResolvers<AiTurnRequest>();
  const { promise: closed, resolve: close } = Promise.withResolvers<void>();
  let emit: ((event: AiTurnEvent) => void) | undefined;
  const finishReviewComment =
    vi.fn<NonNullable<GitHomeAiApi['finishReviewComment']>>();
  let cancelled = false;
  const api = {
    subscribe: vi.fn((listener: (event: AiTurnEvent) => void) => {
      emit = listener;
      return vi.fn();
    }),
    run: vi.fn<GitHomeAiApi['run']>(async (request) => {
      start(request);
      await closed;
      if (cancelled) return { status: 'cancelled' };
      return {
        status: 'ok',
        threadId: 'native-turn',
        text: 'Response',
        pushed,
      };
    }),
    cancel: vi.fn<GitHomeAiApi['cancel']>(async () => {
      cancelled = true;
      close();
    }),
    finishReviewComment,
    finishDiscussionsRead:
      vi.fn<NonNullable<GitHomeAiApi['finishDiscussionsRead']>>(),
  };
  vi.stubGlobal('window', { githomeAi: api });
  const addComment = vi.fn().mockResolvedValue(true);
  const validateAiComment = vi
    .fn<(signal: AbortSignal) => Promise<boolean>>()
    .mockResolvedValue(true);
  const payload = observable.box(
    {
      aiReview: context,
      changes: [change],
      validateAiComment,
      canComment: true,
      ...overrides,
    },
    { deep: false },
  );
  const unmount = new AbortController();
  const diff = {
    get payload() {
      return payload.get();
    },
    filesGitDiffs: [
      {
        change,
        fileKey: change.new_path,
        rows: {
          orderedLineKeys: [anchor.startKey, anchor.endKey],
          baseVirtualRows,
        },
        comments: { addComment },
      },
    ],
    unmountSignal: unmount.signal,
  } as unknown as GitDiffVM;
  const model = new ReviewAiDiscussions(diff);
  model.toggle(change, anchor);
  const thread = model.activeThread!;
  thread.setDraft('Ask why the name changed');
  const run = async () => {
    const turn = model.submit(thread);
    const request = await started;
    const call = (callId: string, body = 'Why did this name change?') =>
      emit?.({
        requestId: request.requestId,
        type: 'publish-review-comment',
        callId,
        body,
      });
    const finish = async () => {
      close();
      await turn;
    };
    const readDiscussions = (callId: string) =>
      emit?.({
        requestId: request.requestId,
        type: 'read-discussions',
        callId,
      });
    return { request, call, finish, readDiscussions };
  };
  return {
    model,
    thread,
    addComment,
    run,
    finishReviewComment,
    validateAiComment,
    payload,
    unmount,
    api,
  };
};

afterEach(() => vi.unstubAllGlobals());

it('reads live GitLab discussions from an inline turn even if diff refresh fails', async () => {
  const report = '{"truncated":false,"discussions":[]}';
  const readAiDiscussions = vi.fn(async () => report);
  const { api, run } = setup({
    ...activeReview,
    loadLatestAiReview: async () => {
      throw new Error('Diff temporarily unavailable');
    },
    readAiDiscussions,
  });
  const { request, readDiscussions, finish } = await run();
  expect(request.canReadDiscussions).toBe(true);
  expect(request.canEdit).toBeUndefined();
  expect(readAiDiscussions).not.toHaveBeenCalled();
  readDiscussions('read-1');
  readDiscussions('read-1');
  await vi.waitFor(() => {
    expect(api.finishDiscussionsRead).toHaveBeenCalledExactlyOnceWith(
      request.requestId,
      'read-1',
      report,
    );
  });
  expect(readAiDiscussions).toHaveBeenCalledExactlyOnceWith(
    expect.any(AbortSignal),
  );
  await finish();
});

describe('Codex review comment publication', () => {
  it('can post a new inline comment after discussion reading fails', async () => {
    const { api, run, addComment, finishReviewComment } = setup({
      ...activeReview,
      loadLatestAiReview: async () => ({
        ...(await latest(forgeReview)()),
        readDiscussions: async () => {
          throw new Error('GitLab rejected the read');
        },
      }),
    });
    const { request, readDiscussions, call, finish } = await run();
    expect(request.canReadDiscussions).toBe(true);
    expect(request.canPublishComment).toBe(true);
    readDiscussions('read-denied');
    await vi.waitFor(() =>
      expect(api.finishDiscussionsRead).toHaveBeenCalledWith(
        request.requestId,
        'read-denied',
        null,
      ),
    );
    call('new-comment', 'Return the promise so Action can await it.');
    await vi.waitFor(() =>
      expect(finishReviewComment).toHaveBeenCalledWith(
        request.requestId,
        'new-comment',
        'published',
      ),
    );
    expect(addComment).toHaveBeenCalledOnce();
    await finish();
  });

  it('can publish to the selected diff range from ordinary Send', async () => {
    const { thread, run, addComment, finishReviewComment, api } =
      setup(activeReview);
    thread.setDraft('Post an inline comment asking why this changed');
    const old = {
      ...thread.record,
      history: {
        threadId: 'prior-native',
        messages: [{ id: 'old', question: 'Why?', answer: 'Context' }],
      },
    };
    thread.updateRecord(old);
    const { request, call, finish } = await run();
    expect(request.canPublishComment).toBe(true);
    expect(request.canEdit).toBe(true);
    expect(api.run).toHaveBeenCalledOnce();
    expect(request.threadId).toBeUndefined();
    expect(JSON.parse(request.context).conversationHistory).toHaveLength(1);

    call('first');
    call('first');
    call('second');
    await vi.waitFor(() =>
      expect(finishReviewComment).toHaveBeenCalledWith(
        request.requestId,
        'first',
        'published',
      ),
    );
    expect(finishReviewComment).toHaveBeenCalledWith(
      request.requestId,
      'second',
      'unavailable',
    );
    expect(addComment).toHaveBeenCalledExactlyOnceWith(
      {
        body: 'Why did this name change?',
        oldPath: 'old.ts',
        newPath: 'new.ts',
        oldLine: null,
        newLine: 5,
        lineRange: {
          start: { oldLine: 4, newLine: null, type: 'old' },
          end: { oldLine: null, newLine: 5, type: 'new' },
        },
      },
      expect.any(AbortSignal),
    );
    await finish();
    expect(thread.publicationResult).toBe('published');
    expect(thread.history.threadId).toBeUndefined();
    expect(thread.history.messages).toHaveLength(2);
  });

  it('rejects tool events if the exact inline target is unverified', async () => {
    const { thread, run, addComment, finishReviewComment } = setup();
    thread.setDraft('Post a comment asking why this was renamed');
    const { request, call, finish } = await run();
    expect(request.canPublishComment).toBeUndefined();
    call('unauthorized');
    expect(finishReviewComment).toHaveBeenCalledWith(
      request.requestId,
      'unauthorized',
      'unavailable',
    );
    expect(addComment).not.toHaveBeenCalled();
    await finish();
    expect(thread.history.threadId).toBe('native-turn');
  });

  it('rejects an action when the displayed diff changes during validation', async () => {
    const {
      payload,
      run,
      addComment,
      validateAiComment,
      finishReviewComment,
      api,
    } = setup(activeReview);
    const { promise: decision, resolve } = Promise.withResolvers<boolean>();
    validateAiComment.mockReturnValue(decision);
    const { request, call, finish } = await run();
    call('stale');
    const signal = validateAiComment.mock.calls[0]?.[0];
    expect(signal?.aborted).toBe(false);
    runInAction(() =>
      payload.set({
        ...payload.get(),
        aiReview: {
          ...forgeReview,
          workspace: { ...forgeReview.workspace, revision: 'b'.repeat(40) },
        },
      }),
    );
    expect(signal?.aborted).toBe(true);
    resolve(true);
    await vi.waitFor(() =>
      expect(finishReviewComment).toHaveBeenCalledWith(
        request.requestId,
        'stale',
        'unavailable',
      ),
    );
    expect(addComment).not.toHaveBeenCalled();
    expect(api.cancel).toHaveBeenCalledExactlyOnceWith(request.requestId);
    await finish();
  });

  it('does not send GitLab quick actions as comments', async () => {
    const { run, addComment, finishReviewComment } = setup(activeReview);
    const { request, call, finish } = await run();
    call('quick-action', 'Example:\n/merge');
    await vi.waitFor(() =>
      expect(finishReviewComment).toHaveBeenCalledWith(
        request.requestId,
        'quick-action',
        'unavailable',
      ),
    );
    expect(addComment).not.toHaveBeenCalled();
    await finish();
  });

  it('reports that an interrupted POST could not be confirmed', async () => {
    const { run, addComment, finishReviewComment, unmount } =
      setup(activeReview);
    const { promise: posted, resolve } = Promise.withResolvers<boolean>();
    addComment.mockReturnValue(posted);
    const { request, call, finish } = await run();
    call('interrupted');
    await vi.waitFor(() => expect(addComment).toHaveBeenCalledOnce());
    unmount.abort();
    expect(addComment.mock.calls[0][1].aborted).toBe(true);
    resolve(false);
    await vi.waitFor(() =>
      expect(finishReviewComment).toHaveBeenCalledWith(
        request.requestId,
        'interrupted',
        'failed',
      ),
    );
    await finish();
  });
});

describe('Local Git access in a Codex review', () => {
  it('renders one submit button and no API or publication mode controls', () => {
    const { thread } = setup(activeReview);
    const viewModels = new VMStore({
      stores: {
        get viewModels(): ViewModelStore {
          return viewModels;
        },
      },
    } as Globals);
    const html = renderToString(() =>
      createComponent(ViewModelsProvider, {
        value: viewModels,
        get children() {
          return createComponent(DiffAiThread, {
            thread,
            onClose: vi.fn(),
            onSubmit: vi.fn(),
          });
        },
      }),
    );
    expect(html.match(/type="submit"/g)).toHaveLength(1);
    expect(html).not.toMatch(/data-ai-(?:publish-comment|forge-write)/);
  });

  it('reads detached questions without exposing the connection in the prompt', async () => {
    const { model, run, thread } = setup({
      aiReview: forgeReview,
      hiddenFileKeys: new Set([change.new_path]),
    });
    expect(model.detachedThread).toBe(thread);
    thread.updateRecord({
      ...thread.record,
      history: {
        threadId: 'ordinary-native-thread',
        messages: [{ id: 'old', question: 'Earlier?', answer: 'Context' }],
      },
    });
    thread.setDraft('Why was this file changed?');
    const { request, finish } = await run();
    expect(request.canEdit).toBeUndefined();
    expect(request.canPublishComment).toBeUndefined();
    expect(request.threadId).toBeUndefined();
    expect(JSON.parse(request.context).conversationHistory).toHaveLength(1);
    expect(request.context).not.toContain(
      forgeReview.forge?.connection.gitToken,
    );
    await finish();
    expect(thread.history.threadId).toBe('native-turn');
    expect(thread.history.messages).toHaveLength(2);
  });

  it('offers local editing on a verified detached review without an inline comment tool', async () => {
    const { model, run, thread } = setup({
      ...activeReview,
      hiddenFileKeys: new Set([change.new_path]),
    });
    expect(model.detachedThread).toBe(thread);
    const { request, finish } = await run();
    expect(request.canEdit).toBe(true);
    expect(request.canPublishComment).toBeUndefined();
    expect(request.threadId).toBeUndefined();
    await finish();
    expect(thread.history.threadId).toBeUndefined();
  });

  it('refreshes the review after Git confirms the push', async () => {
    const loadLatestAiReview = vi.fn(latest(forgeReview));
    const { run, thread } = setup(
      { ...activeReview, loadLatestAiReview },
      true,
    );
    thread.setDraft('Remove this setting');
    const { request, finish } = await run();
    expect(request.canEdit).toBe(true);
    expect(loadLatestAiReview).toHaveBeenCalledTimes(1);
    await finish();
    expect(loadLatestAiReview).toHaveBeenCalledTimes(2);
    expect(thread.history.messages).toHaveLength(1);
  });

  it('only gives read access from a historical diff', async () => {
    const { run, thread } = setup({
      ...activeReview,
      mergeRequestVersionId: 12,
    });
    const { request, finish } = await run();
    expect(request.canEdit).toBeUndefined();
    expect(request.canPublishComment).toBeUndefined();
    await finish();
    expect(thread.error).toBeNull();
  });

  it('only gives read access when the live HEAD differs from the displayed diff', async () => {
    const newest = {
      ...forgeReview,
      workspace: { ...forgeReview.workspace, revision: 'b'.repeat(40) },
    };
    const { run, thread } = setup({
      aiReview: forgeReview,
      loadLatestAiReview: latest(newest),
    });
    const { request, finish } = await run();
    expect(request.canEdit).toBeUndefined();
    expect(request.workspace.revision).toBe(newest.workspace.revision);
    expect(request.canPublishComment).toBeUndefined();
    await finish();
    expect(thread.error).toBeNull();
  });

  it('keeps chat available in read mode if verification fails', async () => {
    const { run, thread } = setup({
      aiReview: forgeReview,
      loadLatestAiReview: async () => {
        throw new Error('No network');
      },
    });
    const { request, finish } = await run();
    expect(request.canEdit).toBeUndefined();
    expect(request.workspace.revision).toBe(forgeReview.workspace.revision);
    expect(request.canPublishComment).toBeUndefined();
    await finish();
    expect(thread.error).toBeNull();
    expect(thread.publicationResult).toBeNull();
  });

  it('does not cancel or show a publication result when closing a running ordinary question', async () => {
    const { model, run, thread, api, addComment } = setup(activeReview);
    const { request, finish } = await run();
    expect(request.canEdit).toBe(true);
    expect(request.canPublishComment).toBe(true);
    model.close();
    expect(api.cancel).not.toHaveBeenCalled();
    expect(addComment).not.toHaveBeenCalled();
    await finish();
    expect(thread.publicationResult).toBeNull();
  });

  it('cancels a running write turn if the selected account changes', async () => {
    const { run, payload, api, thread } = setup(activeReview);
    const { request, finish } = await run();
    runInAction(() =>
      payload.set({
        ...payload.get(),
        aiReview: {
          ...forgeReview,
          forge: {
            ...forgeReview.forge!,
            connection: {
              ...forgeReview.forge!.connection,
              credentialsRevision: 'v2',
            },
          },
        },
      }),
    );
    expect(api.cancel).toHaveBeenCalledExactlyOnceWith(request.requestId);
    await finish();
    expect(thread.history.messages).toHaveLength(0);
  });
});
