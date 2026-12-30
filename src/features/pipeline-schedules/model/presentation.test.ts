import { expect, it } from 'vitest';
import { t } from '@/shared/lib/i18n';
import { filterSchedules, frequency, nextRun, zones } from './presentation';

const row = {
  id: 42,
  active: true,
  ref: 'refs/heads/release-2',
  description: 'Nightly build',
  owner: { username: 'alex' },
  cron: '0 0 * * *',
  cron_timezone: 'UTC',
  next_run_at: '2027-01-03T00:00:00Z',
};

it('matches schedules by their label, owner, ref, timezone or ID', () => {
  for (const search of [' NIGHTLY ', 'alex', 'release-2', 'utc', '#42'])
    expect(filterSchedules([row], search)).toEqual([row]);
  expect(filterSchedules([row], 'no match')).toEqual([]);
});

it('uses readable presets without rewriting a custom cron expression', () => {
  expect(frequency(row.cron)).toBe(t('schedule.daily'));
  expect(frequency('1 4 17 * *')).toBe('1 4 17 * *');
});

it('preserves server-specific zones and handles paused and invalid dates', () => {
  const rails = 'Pacific Time (US & Canada)';
  expect(zones(rails)).toContain(rails);
  expect(nextRun({ ...row, cron_timezone: rails })).toBeTruthy();
  expect(nextRun({ ...row, cron_timezone: 'Europe/Moscow' })).toContain('3:00');
  expect(nextRun({ ...row, active: false })).toBeUndefined();
  expect(nextRun({ ...row, next_run_at: 'invalid' })).toBeUndefined();
});
