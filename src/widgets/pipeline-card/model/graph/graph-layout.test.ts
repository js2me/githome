import { describe, expect, it } from 'vitest';
import type { GitLabJobDC } from '@/shared/api/gitlab';
import {
  groupPipelineStages,
  mergePipelineGraphJobs,
  mergePipelineJobHistory,
  pipelineDependencyLayout,
} from './graph-layout';

const job = (
  id: number,
  stage: string,
  name: string,
  options?: Partial<GitLabJobDC>,
): GitLabJobDC => ({ id, stage, name, status: 'success', ...options });

describe('pipeline graph', () => {
  it('uses GitLab stage order and includes a trigger-only stage missing from metadata', () => {
    const jobs = [
      job(12, 'build', 'build 12'),
      job(2, 'build', 'build 2'),
      job(1, 'test', 'verify'),
      job(13, 'deploy', 'deploy:downstream', { kind: 'trigger' }),
    ];
    const stages = groupPipelineStages(jobs, ['build', 'test'], 'en');
    expect(
      stages.map(({ stage, jobs }) => [stage, jobs.map(({ id }) => id)]),
    ).toEqual([
      ['build', [2, 12]],
      ['test', [1]],
      ['deploy', [13]],
    ]);
  });

  it('layers queued DAG jobs by needs and keeps unnamed optional needs from creating phantom jobs', () => {
    const stages = groupPipelineStages(
      [
        job(1, 'prepare', 'prepare'),
        job(2, 'build', 'build', { needs: [], scheduling_type: 'STAGE' }),
        job(3, 'deploy', 'deploy', {
          needs: ['prepare', 'optional', 'prepare'],
          scheduling_type: 'DAG',
        }),
        job(4, 'deploy', 'launch', { needs: [], scheduling_type: 'DAG' }),
        job(5, 'notify', 'notify'),
      ],
      ['prepare', 'build', 'deploy', 'notify'],
      'en',
    );
    const layout = pipelineDependencyLayout(stages);
    expect(layout.columns.map((column) => column.map(({ id }) => id))).toEqual([
      [1, 4],
      [2, 3],
      [5],
    ]);
    expect(layout.dependencies).toEqual([{ from: 1, to: 3 }]);
  });

  it('renders external statuses but excludes stale attempts and stale actions from the current graph', () => {
    const latest = job(8, 'test', 'smoke', { status: 'running' });
    const external = job(9, 'status', 'external');
    const stale = job(7, 'test', 'smoke', { status: 'failed' });
    const metadata = {
      jobs: { 8: { action: 'play' as const } },
      graphJobs: [stale, job(8, 'test', 'smoke'), external],
      stageOrder: [],
      stageActions: {},
      upstream: null,
    };
    expect(mergePipelineGraphJobs([latest], metadata)).toEqual([
      { ...latest, action: null },
      external,
    ]);
  });

  it('keeps historical attempts in Jobs with newest IDs first and no actions on older attempts', () => {
    const current = job(9, 'build', 'compile', { action: 'retry' });
    const previous = job(7, 'build', 'compile', {
      status: 'failed',
      action: 'retry',
    });
    expect(
      mergePipelineJobHistory(
        [current],
        [previous, { ...current, action: null }],
      ),
    ).toEqual([current, { ...previous, action: null }]);
  });
});
