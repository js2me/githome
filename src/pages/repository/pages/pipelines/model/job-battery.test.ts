import { describe, expect, it } from 'vitest';
import { buildJobBattery, jobTone } from './job-battery';

const job = (id: number, status: string, finishedAt: string | null = null) => ({
  id,
  status,
  name: `job-${id}`,
  finishedAt,
});

describe('pipeline job battery', () => {
  it('combines jobs by tone without counting a job twice', () => {
    const first = job(1, 'success');
    expect(
      buildJobBattery([
        job(3, 'success'),
        job(2, 'manual'),
        first,
        job(4, 'skipped'),
        first,
      ]).segments,
    ).toEqual([
      { tone: 'success', count: 2, statuses: [['success', 2]] },
      { tone: 'manual', count: 1, statuses: [['manual', 1]] },
      { tone: 'neutral', count: 1, statuses: [['skipped', 1]] },
    ]);
  });

  it('keeps distinct labels on one neutral segment', () => {
    expect(
      buildJobBattery([job(1, 'skipped'), job(2, 'canceled')]).segments,
    ).toEqual([
      {
        tone: 'neutral',
        count: 2,
        statuses: [
          ['canceled', 1],
          ['skipped', 1],
        ],
      },
    ]);
  });

  it('selects the last success by finish time, not by job ID', () => {
    const latestSuccess = job(1, 'success', '2026-12-10T13:00:00Z');
    expect(
      buildJobBattery([
        job(2, 'success', '2026-12-10T12:00:00Z'),
        job(3, 'failed', '2026-12-10T14:00:00Z'),
        job(4, 'success'),
        latestSuccess,
      ]).lastSuccessfulJob,
    ).toEqual(latestSuccess);
  });

  it('uses the job ID to break ties and omits the label without a success', () => {
    const last = job(2, 'success');
    expect(
      buildJobBattery([last, job(1, 'success')]).lastSuccessfulJob,
    ).toEqual(last);
    expect(
      buildJobBattery([job(3, 'running')]).lastSuccessfulJob,
    ).toBeUndefined();
  });

  it.each([
    ['success', 'success'],
    ['failed', 'failed'],
    ['manual', 'manual'],
    ['blocked', 'manual'],
    ['running', 'running'],
    ['pending', 'waiting'],
    ['skipped', 'neutral'],
    ['canceled', 'neutral'],
  ])('maps %s to %s', (status, tone) => {
    expect(jobTone(status)).toBe(tone);
  });
});
