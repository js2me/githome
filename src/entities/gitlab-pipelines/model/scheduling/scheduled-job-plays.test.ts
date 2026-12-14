import { afterEach, expect, it, vi } from 'vitest';
import type {
  GitLabJobDC,
  GitLabPipelineGraphMetadataDC,
} from '@/shared/api/gitlab/data-contracts';
import { gitlabApi } from '@/shared/api/gitlab/index';
import { playScope, ScheduledJobPlays } from './scheduled-job-plays';

const connection = {
  id: 'account',
  gitToken: 'test',
  gitlabUrl: 'https://gitlab.test',
};
const target = {
  connection,
  projectId: 1,
  projectPath: 'group/repo',
  pipelineId: 2,
  currentConnection: () => connection,
};
const job: GitLabJobDC = {
  id: 3,
  name: 'deploy',
  stage: 'deploy',
  status: 'created',
  kind: 'build',
  manual: true,
  action: 'cancel',
};
const graph = (
  status: string,
  action: GitLabJobDC['action'],
): GitLabPipelineGraphMetadataDC => ({
  jobs: {},
  stageOrder: [],
  stageActions: {},
  upstream: null,
  graphJobs: [{ ...job, status, action }],
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it.each([false, undefined])('skips a created job with manual=%s', (manual) => {
  const queue = new ScheduledJobPlays();
  const read = vi.spyOn(gitlabApi, 'getPipelineGraphMetadata');
  queue.add(target, { ...job, manual });
  expect(queue.has(playScope(target), job.id)).toBe(false);
  expect(read).not.toHaveBeenCalled();
});

it('waits for GitLab Play and runs the selected attempt once', async () => {
  vi.useFakeTimers();
  const queue = new ScheduledJobPlays();
  vi.spyOn(gitlabApi, 'getPipelineGraphMetadata')
    .mockResolvedValueOnce(graph('created', 'cancel'))
    .mockResolvedValue(graph('manual', 'play'));
  const play = vi.spyOn(gitlabApi, 'playPipelineJob').mockResolvedValue(job);
  queue.add(target, job);
  queue.add(target, job);
  await vi.advanceTimersByTimeAsync(0);
  expect(play).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(15000);
  expect(play).toHaveBeenCalledTimes(1);
  expect(play).toHaveBeenCalledWith(connection, 1, 3, expect.any(AbortSignal));
  expect(queue.has(playScope(target), 3)).toBe(false);
});

it('honors cancellation while the status request is in flight', async () => {
  const queue = new ScheduledJobPlays();
  const read = Promise.withResolvers<GitLabPipelineGraphMetadataDC>();
  vi.spyOn(gitlabApi, 'getPipelineGraphMetadata').mockReturnValue(read.promise);
  const play = vi.spyOn(gitlabApi, 'playPipelineJob').mockResolvedValue(job);
  queue.add(target, job);
  queue.cancel(playScope(target), job.id);
  read.resolve(graph('manual', 'play'));
  await read.promise;
  expect(play).not.toHaveBeenCalled();
});

it.each([
  ['running', 'cancel'],
  ['failed', 'retry'],
  ['manual', null],
] as const)(
  'discards a job with status %s and action %s',
  async (status, action) => {
    const queue = new ScheduledJobPlays();
    vi.spyOn(gitlabApi, 'getPipelineGraphMetadata').mockResolvedValue(
      graph(status, action),
    );
    const play = vi.spyOn(gitlabApi, 'playPipelineJob').mockResolvedValue(job);
    queue.add(target, job);
    await vi.waitFor(() =>
      expect(queue.has(playScope(target), job.id)).toBe(false),
    );
    expect(play).not.toHaveBeenCalled();
  },
);
