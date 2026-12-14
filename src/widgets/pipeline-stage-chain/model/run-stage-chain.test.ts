import { describe, expect, it } from 'vitest';
import { pipelineStatusTone } from '@/entities/gitlab-pipelines/model/pipeline-status-tone';
import { buildRunStageChain, buildStageStatusChain } from './run-stage-chain';

const job = (
  id: number,
  status: string,
  stage: string | null = 'test',
  startedAt: string | null = null,
  finishedAt: string | null = null,
) => ({
  id,
  status,
  stage,
  name: `job-${id}`,
  startedAt,
  finishedAt,
});

describe('pipeline stage chain', () => {
  it('uses pipeline stage order and groups each stage separately', () => {
    const first = job(1, 'success');
    expect(
      buildRunStageChain(
        [
          job(2, 'manual', 'deploy'),
          first,
          job(3, 'success'),
          job(4, 'skipped'),
          first,
          job(5, 'pending', 'notify'),
        ],
        ['build', 'test', 'deploy'],
      ).stages,
    ).toEqual([
      {
        name: 'test',
        segments: [
          { tone: 'success', count: 2, statuses: [['success', 2]] },
          { tone: 'neutral', count: 1, statuses: [['skipped', 1]] },
        ],
      },
      {
        name: 'deploy',
        segments: [{ tone: 'manual', count: 1, statuses: [['manual', 1]] }],
      },
      {
        name: 'notify',
        segments: [{ tone: 'waiting', count: 1, statuses: [['pending', 1]] }],
      },
    ]);
  });

  it('keeps distinct labels in one neutral sector and handles absent stage data', () => {
    expect(
      buildRunStageChain(
        [job(1, 'skipped', null), job(2, 'canceled', null)],
        [],
      ).stages,
    ).toEqual([
      {
        name: null,
        segments: [
          {
            tone: 'neutral',
            count: 2,
            statuses: [
              ['canceled', 1],
              ['skipped', 1],
            ],
          },
        ],
      },
    ]);
  });

  it('shows five individual stages when they all fit', () => {
    const order = ['lint', 'build', 'test', 'deploy', 'verify'];
    const { stages, overflow } = buildRunStageChain(
      order.map((name, index) => job(index, 'success', name)),
      order,
    );
    expect(stages.map(({ name }) => name)).toEqual(order);
    expect(overflow).toBeNull();
  });

  it('uses the fifth node for all remaining stages and sums their job statuses', () => {
    const order = ['lint', 'build', 'test', 'deploy', 'verify', 'release'];
    const jobs = order.map((name, index) => job(index, 'success', name));
    const { stages, overflow } = buildRunStageChain(
      [...jobs, job(10, 'failed', 'release')],
      order,
    );
    expect(stages.map(({ name }) => name)).toEqual(order.slice(0, 4));
    expect(overflow).toEqual({
      names: ['verify', 'release'],
      segments: [
        { tone: 'success', count: 2, statuses: [['success', 2]] },
        { tone: 'failed', count: 1, statuses: [['failed', 1]] },
      ],
    });
  });

  it('prefers a running job and ranks running jobs by their start time', () => {
    const { jobLabel } = buildRunStageChain(
      [
        job(1, 'running', 'test', '2026-12-11T08:01:00Z'),
        job(12, 'running', 'deploy', '2026-12-11T08:00:00Z'),
        job(33, 'failed', 'test', null, '2026-12-11T08:03:00Z'),
      ],
      [],
    );
    expect(jobLabel).toEqual({
      name: 'job-1',
      stage: 'test',
      status: 'running',
    });
  });

  it.each(['failed', 'success'])(
    'labels the most recent completion when it is %s',
    (status) => {
      const { jobLabel } = buildRunStageChain(
        [
          job(1, status, 'test', null, '2026-12-11T08:03:00Z'),
          job(
            12,
            status === 'failed' ? 'success' : 'failed',
            'test',
            null,
            '2026-12-11T08:02:00Z',
          ),
          job(13, 'skipped', 'deploy', null, '2026-12-11T08:05:00Z'),
          job(14, 'pending'),
        ],
        [],
      );
      expect(jobLabel).toEqual({ name: 'job-1', stage: 'test', status });
    },
  );

  it('omits the label when there is no running, failed, or successful job', () => {
    expect(
      buildRunStageChain([job(1, 'manual'), job(2, 'canceled')], []).jobLabel,
    ).toBeNull();
  });

  it('keeps the order and mixed overflow when GitLab only exposes stages', () => {
    const summary = buildStageStatusChain([
      { name: 'lint', status: 'success' },
      { name: 'test', status: 'success' },
      { name: 'build', status: 'success' },
      { name: 'package', status: 'manual' },
      { name: 'deploy', status: 'running' },
      { name: 'notify', status: 'pending' },
    ]);
    expect(summary.stages.map(({ name }) => name)).toEqual([
      'lint',
      'test',
      'build',
      'package',
    ]);
    expect(summary.overflow).toEqual({
      names: ['deploy', 'notify'],
      segments: [
        { tone: 'running', count: 1, statuses: [['running', 1]] },
        { tone: 'waiting', count: 1, statuses: [['pending', 1]] },
      ],
    });
    expect(summary.jobLabel).toBeNull();
  });

  it.each([
    ['success', 'success'],
    ['failed', 'failed'],
    ['manual', 'manual'],
    ['blocked', 'blocked'],
    ['running', 'running'],
    ['pending', 'waiting'],
    ['skipped', 'neutral'],
    ['canceled', 'neutral'],
    ['canceling', 'neutral'],
  ])('maps %s to %s', (status, tone) => {
    expect(pipelineStatusTone(status)).toBe(tone);
  });
});
