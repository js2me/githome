import { expect, it } from 'vitest';
import { readMergeRequestFilters } from '@/shared/lib/gitlab/merge-request-filters';
import { validateFilters } from './advanced';
import { mergeRequestChips } from './chips';

it('selects the offending panel and rejects ambiguous user or date filters', () => {
  const filters = readMergeRequestFilters();
  for (const approved_by of [
    'one,two,three,four,five,six',
    '@one,#2',
    '#0',
    '#1,#2,#-3',
    'None,alice',
  ])
    expect(validateFilters({ ...filters, approved_by })).toEqual({
      panel: 'more',
      message: 'mrExtra.approvalError',
    });
  for (const approved_by of [
    '@one,@two,three,four,five',
    'Any',
    'None',
    '#7,#8',
  ])
    expect(validateFilters({ ...filters, approved_by })).toBeUndefined();
  expect(validateFilters({ ...filters, approver_ids: '1,foo' })).toMatchObject({
    message: 'mrExtra.idError',
  });
  expect(
    validateFilters({ ...filters, source_project_id: '-19' }),
  ).toMatchObject({ message: 'mrExtra.sourceError' });
  expect(
    validateFilters({
      ...filters,
      updated_after: '2026-07-01T02:00:00Z',
      updated_before: '2026-07-01T03:00:00+03:00',
    }),
  ).toEqual({ panel: 'dates', message: 'mrExtra.dateError' });
});

it('clears one chip while preserving every other selected person, label or date', () => {
  const filters = readMergeRequestFilters({
    approved_by: '@alice,@bob',
    assignee: '@cleo,@dan',
    not_labels: 'backend,urgent',
    not_assignee: '@erica,@felix',
    approver_ids: '21,22',
    merged_before: '2026-12-10T10:00:00Z',
    merged_after: '2026-12-10T08:00:00Z',
    scope: 'reviews_for_me',
  });
  const chips = mergeRequestChips(filters);
  expect(chips).toHaveLength(13);
  expect(chips.map((chip) => chip.clear)).toEqual(
    expect.arrayContaining([
      { approved_by: 'bob' },
      { assignee: 'dan' },
      { not_labels: 'backend' },
      { not_assignee: 'erica' },
      { approver_ids: '22' },
      { merged_before: '' },
      { merged_after: '' },
      { scope: '' },
    ]),
  );
  expect(new Set(chips.map((chip) => chip.name)).size).toBe(chips.length);
});
