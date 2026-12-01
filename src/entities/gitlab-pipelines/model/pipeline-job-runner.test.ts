import { afterEach, describe, expect, it, vi } from 'vitest';
import { type GitLabJobDC, gitlabApi } from '@/shared/api/gitlab';
import { PipelineJobRunner } from './pipeline-job-runner';

const job = (id: number, status = 'manual'): GitLabJobDC => ({
  id,
  name: `job-${id}`,
  stage: 'deploy',
  status,
});

const context = () => ({
  scope: 'fixture/1/2',
  connection: {
    id: 'fixture',
    gitToken: 'test',
    gitlabUrl: 'https://gitlab.test',
  },
  projectId: 1,
  signal: new AbortController().signal,
  refresh: vi.fn(async () => {}),
});

describe('PipelineJobRunner', () => {
  afterEach(() => vi.restoreAllMocks());

  it('starts different jobs in parallel and prevents a duplicate click', async () => {
    const pending = Promise.withResolvers<GitLabJobDC>();
    const play = vi
      .spyOn(gitlabApi, 'playPipelineJob')
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce(job(2, 'pending'));
    const runner = new PipelineJobRunner();
    const ctx = context();

    const first = runner.run([job(1)], ctx);
    expect(runner.pendingAction(ctx.scope, 1)).toBe('play');
    expect(runner.pendingAction(ctx.scope, 2)).toBeUndefined();
    await runner.run([job(1), job(2)], ctx);
    expect(play.mock.calls.map(([, , id]) => id)).toEqual([1, 2]);
    expect(runner.pendingAction(ctx.scope, 1)).toBe('play');
    expect(runner.pendingAction(ctx.scope, 2)).toBeUndefined();

    pending.resolve(job(1, 'pending'));
    await first;
    expect(runner.hasPending).toBe(false);
  });

  it('allows the rest of a batch to run after failures and refreshes once', async () => {
    const play = vi
      .spyOn(gitlabApi, 'playPipelineJob')
      .mockRejectedValueOnce(new Error('Denied'))
      .mockResolvedValueOnce(job(2, 'pending'))
      .mockRejectedValueOnce(new Error('Unavailable'));
    const runner = new PipelineJobRunner();
    const ctx = context();

    await runner.run([job(1), job(2), job(3), job(4, 'skipped')], ctx);
    expect(play.mock.calls.map(([, , id]) => id)).toEqual([1, 2, 3]);
    expect(ctx.refresh).toHaveBeenCalledTimes(1);
    expect(runner.errorMessage(ctx.scope)).toContain('job-1 — Denied');
    expect(runner.errorMessage(ctx.scope)).toContain('job-3 — Unavailable');
    expect(runner.errorMessage('another-scope')).toBe('');
    expect(runner.hasPending).toBe(false);
  });

  it('uses the exact GitLab action rather than inferring it from status', async () => {
    const play = vi
      .spyOn(gitlabApi, 'playPipelineJob')
      .mockResolvedValue(job(1, 'pending'));
    const retry = vi
      .spyOn(gitlabApi, 'retryPipelineJob')
      .mockResolvedValue(job(2, 'pending'));
    const runner = new PipelineJobRunner();
    const ctx = { ...context(), allowStatusFallback: false };

    await runner.run(
      [
        { ...job(1, 'success'), action: 'play' },
        { ...job(2, 'success'), action: 'retry', kind: 'trigger' },
        { ...job(3), action: null },
        job(4),
      ],
      ctx,
    );

    expect(play.mock.calls.map(([, , id]) => id)).toEqual([1]);
    expect(retry.mock.calls.map(([, , id]) => id)).toEqual([2]);
    expect(ctx.refresh).toHaveBeenCalledTimes(1);
  });

  it('does not cancel a trigger through the build cancel API', async () => {
    const cancel = vi
      .spyOn(gitlabApi, 'cancelPipelineJob')
      .mockResolvedValue(job(2, 'canceled'));
    const runner = new PipelineJobRunner();
    await runner.run(
      [
        { ...job(1, 'pending'), kind: 'trigger' },
        { ...job(2, 'pending'), kind: 'build' },
        { ...job(3, 'running'), action: null },
      ],
      context(),
    );

    expect(cancel.mock.calls.map(([, , id]) => id)).toEqual([2]);
  });

  it('asks for all configured confirmations before sending a batch', async () => {
    const play = vi
      .spyOn(gitlabApi, 'playPipelineJob')
      .mockResolvedValue(job(1, 'pending'));
    const retry = vi
      .spyOn(gitlabApi, 'retryPipelineJob')
      .mockResolvedValue(job(2, 'pending'));
    const confirm = vi
      .fn()
      .mockReturnValueOnce(true)
      .mockReturnValueOnce(false);
    const runner = new PipelineJobRunner();
    const ctx = { ...context(), confirm };
    const retryJob: GitLabJobDC = {
      ...job(2, 'failed'),
      action: 'retry',
      manual_confirmation: 'Retry deploy now?',
    };

    await runner.run(
      [
        { ...job(1), action: 'play', manual_confirmation: 'Deploy now?' },
        retryJob,
      ],
      ctx,
    );

    expect(confirm.mock.calls).toEqual([
      ['Deploy now?'],
      ['Retry deploy now?'],
    ]);
    expect(play).not.toHaveBeenCalled();
    expect(retry).not.toHaveBeenCalled();
    expect(ctx.refresh).not.toHaveBeenCalled();
    expect(runner.hasPending).toBe(false);

    confirm.mockReturnValueOnce(true);
    await runner.run([retryJob], ctx);
    expect(retry.mock.calls.map(([, , id]) => id)).toEqual([2]);
  });

  it('unschedules delayed jobs rather than canceling them', async () => {
    const unschedule = vi
      .spyOn(gitlabApi, 'unschedulePipelineJob')
      .mockResolvedValue(undefined);
    const runner = new PipelineJobRunner();
    const ctx = context();

    await runner.run([job(1, 'scheduled')], ctx);

    expect(unschedule).toHaveBeenCalledWith(ctx.connection, 1, ctx.signal);
    expect(ctx.refresh).toHaveBeenCalledTimes(1);
  });
});
