import { expect, it } from 'vitest';
import type { Milestone } from '@/shared/api/gitlab/endpoints/projects/milestones/contracts';
import { validDate } from '@/shared/api/gitlab/endpoints/projects/milestones/normalize';
import { MilestoneDraft } from './draft';
import { searchMilestones, statusOf, today } from './list';

const item: Milestone = {
  id: 2,
  iid: 4,
  title: 'Release',
  description: 'Ship it',
  start: '2028-02-28',
  due: '2028-03-01',
  state: 'active',
  own: true,
  expired: false,
  updated: '2026-01-03T12:00:00Z',
};
it.each(['2020-02-29', '2028-02-29', '', '2028-12-31'])(
  'uses a calendar date or unset value %s',
  (date) => {
    expect(validDate(date)).toBe(true);
  },
);
it.each([
  '2027-02-29',
  '2028-04-31',
  '0000-01-01',
  '2028-13-01',
  '2028-03-1',
  '2028-03-02T00:00:00Z',
  '2028-01-01 ',
])('rejects malformed or non-calendar dates %s', (date) => {
  expect(validDate(date)).toBe(false);
});
it('does not silently clear an incomplete manual date, supports clear and restore', () => {
  const draft = new MilestoneDraft(item);
  expect(draft.dirty).toBe(false);
  draft.change('due', '', true);
  expect(draft.ready).toBe(false);
  draft.clearDates();
  expect(draft.ready).toBe(true);
  expect(draft.fields).toMatchObject({ due: '', start: '' });
  draft.change('due', item.due);
  draft.change('start', item.start);
  expect(draft.dirty).toBe(false);
  draft.change('start', '2028-03-02');
  expect(draft.ready).toBe(false);
  draft.change('start', item.due);
  expect(draft.ready).toBe(true);
});
it('uses local calendar boundaries and never closes an active milestone in the client', () => {
  expect(today(new Date(2028, 1, 29, 0, 1))).toBe('2028-02-29');
  expect(statusOf(item, '2028-02-27')).toBe('statusUpcoming');
  expect(statusOf(item, '2028-02-28')).toBe('statusActive');
  expect(statusOf(item, '2028-03-01')).toBe('statusActive');
  expect(statusOf(item, '2028-03-02')).toBe('statusExpired');
  expect(statusOf({ ...item, state: 'closed' }, '2028-03-02')).toBe(
    'statusClosed',
  );
});
it('separates inherited, closed, upcoming and active entries, and searches descriptions', () => {
  const list = [
    item,
    { ...item, id: 3, state: 'closed' as const },
    {
      ...item,
      id: 4,
      title: 'General',
      own: false,
      group: 8,
      start: '',
      due: '',
    },
  ];
  const date = '2028-02-01';
  expect(
    searchMilestones(list, 'active', 'ship', date).map((row) => row.id),
  ).toEqual([2, 4]);
  expect(searchMilestones(list, 'closed', '', date)[0].id).toBe(3);
  expect(searchMilestones(list, 'inherited', '', date)[0].id).toBe(4);
  expect(searchMilestones(list, 'upcoming', '', date)).toEqual([item]);
  expect(searchMilestones(list, 'overdue', '', '2028-03-02')).toEqual([item]);
  expect(searchMilestones(list, 'own', '', date)).toHaveLength(2);
});
