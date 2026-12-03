import { expect, it } from 'vitest';
import { activityWindow, buildActivityCalendar } from './calendar';

it('lays out twelve Monday-first weeks with future dates left blank', () => {
  const range = activityWindow(new Date(2026, 11, 3, 12));
  const { days, today, weekTotal } = buildActivityCalendar(range, []);

  expect(range.after).toBe('2026-09-12');
  expect(new Date(days[0].timestamp).toISOString()).toBe(
    '2026-09-14T00:00:00.000Z',
  );
  expect(days).toHaveLength(84);
  expect(days.filter((day) => day.timestamp > today)).toHaveLength(3);
  expect(weekTotal).toBe(0);
});

it('counts local calendar days and distinguishes today from the rolling week', () => {
  const range = activityWindow(new Date(2026, 11, 3, 12));
  const { days, todayCount, weekTotal } = buildActivityCalendar(
    range,
    [
      new Date(2026, 8, 13, 23, 59).toISOString(),
      new Date(2026, 8, 14, 0, 1).toISOString(),
      new Date(2026, 8, 14, 23, 59).toISOString(),
      new Date(2026, 10, 26, 23, 59).toISOString(),
      new Date(2026, 10, 27, 0, 1).toISOString(),
      new Date(2026, 11, 3, 0, 1).toISOString(),
      new Date(2026, 11, 4, 0, 1).toISOString(),
      'invalid',
    ].map((created_at, id) => ({ id, created_at })),
  );

  expect(todayCount).toBe(1);
  expect(weekTotal).toBe(2);
  expect(days[0]).toMatchObject({ count: 2, level: 2 });
  expect(days[1]).toMatchObject({ count: 0, level: 0 });
  expect(days.at(-1)?.count).toBe(0);
});

it('keeps recent actions first and uses the resource behind GitLab notes', () => {
  const range = activityWindow(new Date(2026, 11, 3, 12));
  const { days } = buildActivityCalendar(range, [
    {
      id: 1,
      created_at: new Date(2026, 11, 3, 8).toISOString(),
      project_id: 4,
      action_name: 'pushed to',
      push_data: { ref: 'main' },
    },
    {
      id: 2,
      created_at: new Date(2026, 11, 3, 10).toISOString(),
      project_id: 4,
      target_iid: 99,
      target_type: 'Note',
      note: { noteable_type: 'MergeRequest', noteable_iid: 42 },
      action_name: 'commented on',
    },
  ]);

  expect(
    days.find(({ timestamp }) => timestamp === range.today)?.entries,
  ).toMatchObject([
    {
      id: 2,
      kind: 'commented',
      title: '!42',
      target: { type: 'MergeRequest', projectId: '4', iid: '42' },
    },
    {
      id: 1,
      kind: 'push',
      title: 'main',
      target: { type: 'Project', projectId: '4' },
    },
  ]);
});

it('marks only the days and counters covered by the pages so far as complete', () => {
  const range = activityWindow(new Date(2026, 11, 3, 12));
  const today = { id: 1, created_at: new Date(2026, 11, 3, 8).toISOString() };
  const older = { id: 2, created_at: new Date(2026, 10, 26, 8).toISOString() };

  expect(buildActivityCalendar(range, [today], true)).toMatchObject({
    todayCount: 1,
    todayComplete: false,
    weekTotal: 1,
    weekComplete: false,
  });
  const partial = buildActivityCalendar(range, [today, older], true);
  expect(partial).toMatchObject({ todayComplete: true, weekComplete: true });
  expect(partial.days[0]).toMatchObject({ count: 0, complete: false });
  expect(buildActivityCalendar(range, [today, older]).days[0]).toMatchObject({
    count: 0,
    complete: true,
  });
});
