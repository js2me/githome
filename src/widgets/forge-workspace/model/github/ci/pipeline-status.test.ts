import { describe, expect, it } from 'vitest';
import { githubPipelineJob, githubPipelineStatus } from './pipeline-status';

describe('GitHub Actions pipeline data', () => {
  it.each([
    ['completed', 'failure', 'failed'],
    ['completed', 'cancelled', 'canceled'],
    ['completed', 'timed_out', 'failed'],
    ['completed', 'neutral', 'skipped'],
    ['completed', 'success', 'success'],
    ['queued', null, 'pending'],
    ['in_progress', 'failure', 'running'],
  ])('maps %s / %s to %s', (status, conclusion, expected) => {
    expect(githubPipelineStatus({ status, conclusion })).toBe(expected);
  });

  it('keeps the run grouping and job timing without inventing dependencies', () => {
    const job = githubPipelineJob(
      {
        id: 42,
        name: 'Build',
        status: 'completed',
        conclusion: 'success',
        started_at: '2026-11-30T00:00:00Z',
        completed_at: '2026-11-30T00:00:23Z',
        runner_name: 'worker',
        html_url: 'https://github.com/team/repo/actions/runs/1/job/42',
      },
      'CI',
    );
    expect(job).toMatchObject({
      id: 42,
      name: 'Build',
      stage: 'CI',
      status: 'success',
      duration: 23,
      runner: { name: 'worker' },
    });
    expect(job.web_url).toContain('/job/42');
  });
});
