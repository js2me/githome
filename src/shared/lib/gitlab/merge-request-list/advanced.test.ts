import { expect, it } from 'vitest';
import { parseMergeRequestsLocation } from '../links/merge-request';
import {
  mergeRequestFilterQuery,
  readMergeRequestFilters,
} from '../merge-request-filters';
import {
  advancedFields,
  advancedFilters,
  dateFields,
  localDateTime,
  parseDateTime,
  tokens,
} from './advanced';

it('converts a GitLab link with array conditions to a shareable list URL', () => {
  const params = new URLSearchParams({
    state: 'merged',
    scope: 'reviews_for_me',
    author_id: '102',
    reviewer_id: 'Any',
    reviewer_username: 'ignored',
    merge_user_username: '@joe',
    my_reaction_emoji: ':eyes:',
    environment: 'review/feat+group',
    'not[reviewer_id]': '27',
    'not[author_username]': 'alice',
    'not[milestone_title]': '1.0 + 2.0',
    'not[my_reaction_emoji]': 'heart',
    sort: 'merged_asc',
    wip: 'no',
    in: 'description',
    merged_before: '2026-12-01T15:30:10+03:00',
  });
  for (const [key, values] of Object.entries({
    'iids[]': ['15', '2'],
    'assignee_username[]': ['@kim', 'bob', 'kim'],
    'label_name[]': ['urgent', 'needs approval'],
    'approved_by_ids[]': ['14', '16'],
    'approver_ids[]': ['13', '16'],
    'not[assignee_username][]': ['alice', '@mary'],
    'not[label_name][]': ['backlog', 'ui::ready'],
  }))
    for (const value of values) params.append(key, value);
  const link = parseMergeRequestsLocation(
    `https://gitlab.test/team/sub/project/-/merge_requests?${params}`,
  );
  expect(link).toMatchObject({
    path: '/team/sub/project',
    origin: 'https://gitlab.test',
    search: '!15,!2',
    author: '#102',
    state: 'merged',
    filters: {
      scope: 'reviews_for_me',
      search_in: 'description',
      reviewer_id: 'Any',
      assignee: 'kim,bob',
      labels: 'urgent,needs approval',
      approved_by: '#14,#16',
      approver_ids: '13,16',
      merge_user: 'joe',
      not_reviewer: '#27',
      not_author: 'alice',
      not_assignee: 'alice,mary',
      not_milestone: '1.0 + 2.0',
      not_reaction: 'heart',
      not_labels: 'backlog,ui::ready',
      environment: 'review/feat+group',
      reaction: 'eyes',
      merged_before: '2026-12-01T12:30:10.000Z',
      draft: 'false',
      order_by: 'merged_at',
      sort: 'asc',
    },
  });
  expect(link?.filters).not.toHaveProperty('reviewer');
  const filters = readMergeRequestFilters(link?.filters);
  expect(readMergeRequestFilters(mergeRequestFilterQuery(filters))).toEqual(
    filters,
  );
});

it('keeps username, ID and presence filters separate', () => {
  const url =
    'https://gitlab.test/g/p/-/merge_requests?approved_by_usernames[]=amy&approved_by_username[]=bob&assignee_id=None&approver_ids[]=Any&merge_user_id=17&not[assignee_id]=33';
  expect(parseMergeRequestsLocation(url)?.filters).toEqual({
    approved_by: 'amy,bob',
    assignee_id: 'None',
    approver_ids: 'Any',
    merge_user: '#17',
    not_assignee: '#33',
  });
  expect(
    readMergeRequestFilters({
      assignee_id: '65',
      assignee: '@ignored',
      reviewer_id: '0',
      reviewer: '@alice',
    }),
  ).toMatchObject({ assignee_id: '65', assignee: '', reviewer: 'alice' });
  expect(tokens(' , @amy, bob,amy,,', true)).toEqual(['amy', 'bob']);
  expect(tokens(' @label, @label, #123')).toEqual(['@label', '#123']);
});

it('drops unrecognized fields and clears every filter without touching unrelated page parameters', () => {
  expect(
    advancedFilters({
      account: 'ignored',
      scope: 'admin',
      search_in: 'all',
      reviewer_id: '0',
      assignee_id: [],
      approved_by: '#42,user',
      approver_ids: '0,1',
      source_project_id: '9007199254740993',
      non_archived: 'any',
      created_after: '2026-02-30T10:00:00Z',
      merged_before: 'tomorrow',
    }),
  ).toEqual({});
  const cleared = mergeRequestFilterQuery(readMergeRequestFilters());
  for (const name of advancedFields) expect(cleared).toHaveProperty(name, null);
  for (const name of ['q', 'account', 'state', 'tab', 'author'])
    expect(cleared).not.toHaveProperty(name);
});

it('round-trips local date controls across offsets and all MR periods', () => {
  for (const value of [
    '2026-01-15T03:00:00+01:00',
    '2026-02-28T13:12:00.345Z',
    '2026-07-03T14:46:05-06:00',
  ]) {
    const iso = new Date(value).toISOString();
    expect(parseDateTime(value)).toBe(iso);
    expect(parseDateTime(localDateTime(iso))).toBe(iso);
    for (const key of dateFields)
      expect(advancedFilters({ [key]: value })).toEqual({ [key]: iso });
  }
  expect(localDateTime('invalid')).toBe('');
  expect(parseDateTime('2025-02-29T12:00:00.000Z')).toBeUndefined();
  expect(parseDateTime('2024-02-29T12:00:00Z')).toBe(
    '2024-02-29T12:00:00.000Z',
  );
  expect(parseDateTime('2026-12-10')).toBeUndefined();
});
