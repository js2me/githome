import { environmentManager, isServer } from '@tanstack/query-core';
import { queryClient } from 'mobx-tanstack-query/preset';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readMergeRequestFilters } from '@/shared/lib/gitlab/merge-request-filters';
import { buildGitlabPath } from '../../../client';
import { createInfiniteGitlabQuery } from '../../core/create-query';
import { gitlabRestResourceKey } from '../../core/keys';
import { createProjectMergeRequestListQuery } from '../list';

const account = {
  id: 'work',
  credentialsRevision: 'r1',
  gitlabUrl: 'https://gitlab.example/gitlab',
  gitToken: 'work-test-secret',
};
const personal = { ...account, id: 'home', gitToken: 'home-test-secret' };
const apiPath = '/projects/71/merge_requests';
const requests: { url: URL; token: string | null }[] = [];
let controller: AbortController;
const context = (activeConnection = account) => ({
  globals: { stores: { settings: { activeConnection } } },
  abortSignal: controller.signal,
});
const keys = (connection = account) =>
  queryClient
    .getQueryCache()
    .findAll({ queryKey: gitlabRestResourceKey(connection, apiPath) })
    .map((entry) => entry.queryKey);

beforeEach(() => {
  environmentManager.setIsServer(() => false);
  controller = new AbortController();
  vi.stubGlobal('fetch', async (input: string, init: RequestInit) => {
    const url = new URL(input, 'https://app.example');
    requests.push({
      url,
      token: new Headers(init.headers).get('PRIVATE-TOKEN'),
    });
    const next = url.searchParams.get('page') === '1';
    return Response.json([{ iid: next ? 12 : 15 }], {
      headers: { 'X-Next-Page': next ? '2' : '' },
    });
  });
});
afterEach(() => {
  controller.abort();
  requests.length = 0;
  queryClient.clear();
  environmentManager.setIsServer(() => isServer);
  vi.unstubAllGlobals();
});

it('appends repeated parameters beside scalar filters and an existing query string', () => {
  expect(
    buildGitlabPath('/tree?ref=main', {
      'iids[]': [12, 15],
      'not[assignee_username][]': ['@alice', 'a+b/c d'],
      order_by: 'updated_at',
      draft: false,
      page: 2,
      empty: [],
      missing: null,
    }),
  ).toBe(
    '/tree?ref=main&iids%5B%5D=12&iids%5B%5D=15&not%5Bassignee_username%5D%5B%5D=%40alice&not%5Bassignee_username%5D%5B%5D=a%2Bb%2Fc+d&order_by=updated_at&draft=false&page=2',
  );
  expect(buildGitlabPath('/tree', { none: [], skip: undefined })).toBe('/tree');
});

it('sends every identity and IID to GitLab on every page, with the token in the header only', async () => {
  const query = createProjectMergeRequestListQuery({
    ...context(),
    params: () => ({
      projectId: 71,
      filter: 'merged',
      search: '!12, !15, !12',
      authorUsername: '#901',
      filters: readMergeRequestFilters({
        scope: 'reviews_for_me',
        assignee: '@anna, @tim,anna',
        reviewer_id: 'None',
        reviewer: 'ignored',
        approved_by: '@ben, kim',
        approver_ids: '4,8,4',
        merge_user: '#104',
        not_author: '#42',
        not_reviewer: '@joe',
        not_assignee: '@alice,bob',
        labels: 'high priority,client::iOS',
        not_labels: 'release,urgent',
        not_milestone: '1.0 + 2.0',
        source_branch: 'fix/@tim/a+b',
        not_reaction: ':thumbsdown:',
        reaction: ':heart:',
        environment: 'review/a+b c',
        deployed_after: '2026-11-30T09:30:00+03:00',
        updated_before: '2026-10-02T01:02:03Z',
        merged_after: '2026-11-30T03:04:05-04:00',
        source_project_id: '1',
        non_archived: 'false',
      }),
    }),
  });
  await vi.waitFor(() => expect(query.data?.pages[0].items[0].iid).toBe(12));
  await query.fetchNextPage();
  expect(requests).toHaveLength(2);
  for (const [index, { url, token }] of requests.entries()) {
    expect(url.pathname).toMatch(/\/api\/v4\/projects\/71\/merge_requests$/);
    expect(token).toBe(account.gitToken);
    expect(url.href).not.toContain(account.gitToken);
    const params = url.searchParams;
    expect(params.getAll('iids[]')).toEqual(['12', '15']);
    expect(params.getAll('assignee_username[]')).toEqual(['anna', 'tim']);
    expect(params.getAll('approved_by_usernames[]')).toEqual(['ben', 'kim']);
    expect(params.getAll('approver_ids[]')).toEqual(['4', '8']);
    expect(params.getAll('not[assignee_username][]')).toEqual(['alice', 'bob']);
    expect(Object.fromEntries(params)).toMatchObject({
      page: String(index + 1),
      state: 'merged',
      scope: 'reviews_for_me',
      author_id: '901',
      reviewer_id: 'None',
      merge_user_id: '104',
      'not[author_id]': '42',
      'not[reviewer_username]': 'joe',
      'not[labels]': 'release,urgent',
      'not[milestone]': '1.0 + 2.0',
      'not[my_reaction_emoji]': 'thumbsdown',
      labels: 'high priority,client::iOS',
      source_branch: 'fix/@tim/a+b',
      my_reaction_emoji: 'heart',
      environment: 'review/a+b c',
      deployed_after: '2026-11-30T06:30:00.000Z',
      updated_before: '2026-10-02T01:02:03.000Z',
      merged_after: '2026-11-30T07:04:05.000Z',
    });
    for (const key of [
      'source_project_id',
      'non_archived',
      'reviewer_username',
      'author_username',
      'search',
      'in',
      'approved_by_ids[]',
      'merge_user_username',
    ])
      expect(params.has(key)).toBe(false);
  }
  expect(keys()).toHaveLength(1);
  expect(JSON.stringify(keys())).not.toContain(account.gitToken);
});

it('keeps the two approval formats mutually exclusive and supports description search', async () => {
  const query = createProjectMergeRequestListQuery({
    ...context(personal),
    params: () => ({
      projectId: 71,
      filter: 'opened',
      search: 'IP + URL',
      filters: readMergeRequestFilters({
        search_in: 'title,description',
        scope: 'assigned_to_me',
        approved_by: '#1,#2',
        assignee_id: 'Any',
        assignee: 'ignored',
        reviewer_id: '7',
        not_assignee: '#13',
        not_reviewer: '#3',
        merge_user: '@marie',
      }),
    }),
  });
  await vi.waitFor(() => expect(query.data?.pages).toHaveLength(1));
  const [{ url, token }] = requests;
  expect(token).toBe(personal.gitToken);
  const params = url.searchParams;
  expect(params.getAll('approved_by_ids[]')).toEqual(['1', '2']);
  expect(Object.fromEntries(params)).toMatchObject({
    in: 'title,description',
    search: 'IP + URL',
    scope: 'assigned_to_me',
    assignee_id: 'Any',
    reviewer_id: '7',
    'not[assignee_id]': '13',
    'not[reviewer_id]': '3',
    merge_user_username: 'marie',
  });
  for (const key of [
    'iids[]',
    'approved_by_usernames[]',
    'assignee_username[]',
    'not[assignee_username][]',
    'not[reviewer_username]',
    'merge_user_id',
  ])
    expect(params.has(key)).toBe(false);
  expect(keys()).toHaveLength(0);
  expect(keys(personal)).toHaveLength(1);
});

it('isolates accounts, credential revisions, scalar and repeated query values in the cache', async () => {
  const rotated = {
    ...account,
    credentialsRevision: 'r2',
    gitToken: 'other-test-secret',
  };
  function list(connection: typeof account, ids: string | number[]) {
    return createInfiniteGitlabQuery({
      ...context(connection),
      params: () => ({
        path: apiPath,
        query: {
          'iids[]': ids,
          per_page: 20,
          draft: false,
          missing: [],
          ignored: null,
        },
      }),
    });
  }
  const queries = [
    list(account, '1,2'),
    list(account, [1, 2]),
    list(personal, [1, 2]),
    list(rotated, [1, 2]),
  ];
  await vi.waitFor(() =>
    expect(queries.every((query) => !!query.data)).toBe(true),
  );
  expect(requests).toHaveLength(4);
  expect(keys()).toHaveLength(2);
  expect(keys(personal)).toHaveLength(1);
  expect(keys(rotated)).toHaveLength(1);
  expect(keys().map((key) => key.at(-3))).toEqual(
    expect.arrayContaining([
      { 'iids[]': '1,2', per_page: '20', draft: 'false' },
      { 'iids[]': ['1', '2'], per_page: '20', draft: 'false' },
    ]),
  );
  for (const connection of [account, personal, rotated]) {
    expect(JSON.stringify(keys(connection))).not.toContain(connection.gitToken);
    const matching = requests.filter(
      ({ token }) => token === connection.gitToken,
    );
    expect(
      matching.filter(
        ({ url }) => url.searchParams.getAll('iids[]').length === 2,
      ),
    ).toHaveLength(1);
    for (const { url } of matching)
      expect(url.href).not.toContain(connection.gitToken);
  }
});
