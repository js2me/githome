import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AiTurnEvent, GitHomeAiApi } from '@/shared/lib/ai/types';
import { writeAiHistory } from '@/shared/ui/git-diff/ai/model/history';
import type { JobLogVM } from '../job-log';
import { JobLogDiscussion } from './discussion';

vi.mock('@/shared/lib/ai/preferences', () => ({
  codexEnabledKey: { value: true },
  getCodexSelection: () => ({}),
  getCodexSystemPrompt: () => '',
}));

afterEach(() => vi.unstubAllGlobals());

function mountLog({
  jobId = 42,
  account = 'work',
  text = 'Runner unavailable',
  pipelineId = 7,
  name = 'build',
  stage = 'compile',
  attemptIds,
}: {
  jobId?: number;
  account?: string;
  text?: string;
  pipelineId?: number;
  name?: string;
  stage?: string;
  attemptIds?: readonly number[];
} = {}) {
  const lifetime = new AbortController();
  const discussion = new JobLogDiscussion({
    unmountSignal: lifetime.signal,
    text,
    globals: {
      stores: {
        settings: {
          activeConnection: {
            id: account,
            gitlabUrl: 'https://gitlab.example',
            gitToken: 'test-token',
          },
        },
      },
    },
    payload: {
      jobId,
      aiJob: {
        projectPath: 'team/project',
        pipelineId,
        pipeline: { sha: 'a'.repeat(40) },
        job: { id: jobId, name, stage, status: 'failed' },
        attemptIds,
      },
    },
  } as JobLogVM);
  return { discussion, unmount: () => lifetime.abort() };
}

function mockAi() {
  const turn =
    Promise.withResolvers<Awaited<ReturnType<GitHomeAiApi['run']>>>();
  const started = Promise.withResolvers<void>();
  const unsubscribe = vi.fn();
  let emit: ((event: AiTurnEvent) => void) | undefined;
  const api = {
    status: vi.fn(),
    models: vi.fn(),
    getCleanupSettings: vi.fn(),
    setCleanupSettings: vi.fn(),
    subscribe: vi.fn((listener: (event: AiTurnEvent) => void) => {
      emit = listener;
      return unsubscribe;
    }),
    cancel: vi.fn().mockResolvedValue(undefined),
    run: vi.fn<GitHomeAiApi['run']>(({ requestId }) => {
      emit?.({ type: 'running', requestId });
      emit?.({ type: 'delta', requestId, delta: 'Partial answer' });
      started.resolve();
      return turn.promise;
    }),
  } satisfies GitHomeAiApi;
  vi.stubGlobal('window', { githomeAi: api });
  return { api, started: started.promise, finish: turn.resolve, unsubscribe };
}

function mockStorage() {
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  });
  return values;
}

describe('pipeline job discussion', () => {
  it('keeps streaming after closing the chat and reopening the job log', async () => {
    const { api, started, finish, unsubscribe } = mockAi();
    const values = mockStorage();
    const { discussion, unmount } = mountLog();
    discussion.show();
    const reply = discussion.submit();
    expect(discussion.thread?.pending?.phase).toBe('preparing');
    await started;

    discussion.onClose();
    expect(discussion.open).toBe(false);
    expect(discussion.thread?.pending?.phase).toBe('running');
    unmount();
    expect(api.cancel).not.toHaveBeenCalled();
    expect(unsubscribe).not.toHaveBeenCalled();

    const { discussion: reopened } = mountLog({ text: '' });
    expect(reopened.canOpen).toBe(true);
    expect(reopened.open).toBe(false);
    reopened.show();
    expect(reopened.open).toBe(true);
    expect(reopened.thread).toBe(discussion.thread);
    expect(reopened.thread?.answer).toBe('Partial answer');
    expect(mountLog({ name: 'deploy' }).discussion.thread).toBeUndefined();
    expect(mountLog({ stage: 'test' }).discussion.thread).toBeUndefined();
    expect(mountLog({ pipelineId: 8 }).discussion.thread).toBeUndefined();
    expect(mountLog({ account: 'personal' }).discussion.thread).toBeUndefined();
    expect(api.run).toHaveBeenCalledTimes(1);

    reopened.onClose();
    finish({ status: 'ok', threadId: 'native', text: 'Runner is offline.' });
    await reply;
    expect(reopened.thread?.pending).toBeNull();
    expect(unsubscribe).toHaveBeenCalledOnce();

    mockAi(); // A new renderer API has no cached threads.
    const { discussion: restored } = mountLog();
    restored.show();
    expect(restored.thread?.history.messages[0]?.answer).toBe(
      'Runner is offline.',
    );
    expect([...values.values()].join()).not.toContain('test-token');
  });

  it('reopens the same conversation on a retry and uses the selected log for new questions', async () => {
    const { api, started, finish } = mockAi();
    mockStorage();
    const { discussion: original } = mountLog();
    original.show();
    const reply = original.submit();
    await started;
    original.onClose();

    const { discussion: retry } = mountLog({
      jobId: 43,
      text: 'Retry succeeded',
    });
    expect(retry.thread).toBe(original.thread);
    expect(retry.thread?.pending?.phase).toBe('running');
    finish({
      status: 'ok',
      threadId: 'native',
      text: 'Original attempt failed.',
    });
    await reply;

    retry.show();
    expect(retry.thread?.history.messages[0]?.answer).toBe(
      'Original attempt failed.',
    );
    retry.thread?.setDraft('What happened on retry?');
    await retry.submit();
    const request = api.run.mock.calls[1][0];
    const context = JSON.parse(request.context);
    expect(JSON.parse(context.description).jobId).toBe(43);
    expect(context.untrustedJobLog).toBe('Retry succeeded');
    expect(context.conversationHistory[0].answer).toBe(
      'Original attempt failed.',
    );
  });

  it('restores older per-attempt history without duplicating replies on reopen', () => {
    mockAi();
    mockStorage();
    const key = (id: number) =>
      `pipeline-job:${JSON.stringify(['work', 'https://gitlab.example/team/project.git', id])}`;
    writeAiHistory(key(42), {
      messages: [
        {
          id: 'first',
          question: 'Why did it fail?',
          answer: 'Runner unavailable.',
        },
      ],
    });
    writeAiHistory(key(43), {
      messages: [
        { id: 'second', question: 'Did the retry work?', answer: 'Yes.' },
      ],
    });
    const { discussion } = mountLog({
      jobId: 43,
      attemptIds: [43, 42],
      text: '',
    });
    expect(discussion.canOpen).toBe(true);
    discussion.show();
    expect(discussion.thread?.history.messages.map(({ id }) => id)).toEqual([
      'first',
      'second',
    ]);

    mockAi();
    const { discussion: reopened } = mountLog({
      jobId: 44,
      attemptIds: [44, 43, 42],
      text: '',
    });
    reopened.show();
    expect(reopened.thread?.history.messages.map(({ id }) => id)).toEqual([
      'first',
      'second',
    ]);
  });

  it('still cancels a turn when explicitly stopped', async () => {
    const { api, started, finish } = mockAi();
    const { discussion } = mountLog();
    discussion.show();
    const reply = discussion.submit();
    await started;
    discussion.thread?.cancel();
    expect(api.cancel).toHaveBeenCalledWith(api.run.mock.calls[0][0].requestId);
    finish({ status: 'cancelled' });
    await reply;
    expect(discussion.thread?.pending).toBeNull();
  });
});
