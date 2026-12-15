import { queryClient } from 'mobx-tanstack-query/preset';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { gitlabRestResourceKey } from '@/shared/api/gitlab/queries/core/keys';
import { mergeRequestDetailKey } from '@/shared/api/gitlab/queries/merge-requests/detail-key';
import { closeExpiredMergeRequests } from './check';

const connection = {
  id: 'test',
  gitlabUrl: 'https://gitlab.example',
  gitToken: 'token',
};
const cutoff = Date.parse('2026-05-01T12:00:00Z');
const before = new Date(cutoff - 1).toISOString();
const boundary = new Date(cutoff).toISOString();
const after = new Date(cutoff + 1).toISOString();
const mr = (iid: number) => ({
  id: 100 + iid,
  iid,
  project_id: 77,
  state: 'opened',
  created_at: before,
  updated_at: after,
});
const request = vi.fn<typeof fetch>();
const run = () =>
  closeExpiredMergeRequests(
    connection,
    77,
    cutoff,
    new AbortController().signal,
  );
const writes = () =>
  request.mock.calls.filter(([, init]) => init?.method === 'PUT');

beforeEach(() => {
  vi.stubGlobal('fetch', request.mockReset());
});
afterEach(() => {
  vi.unstubAllGlobals();
  queryClient.clear();
});

it('finishes paging before closing only strictly older open MRs, then refreshes this account’s lists and details', async () => {
  const path = '/projects/77/merge_requests';
  const detail = mergeRequestDetailKey(connection, 77, 1);
  const list = gitlabRestResourceKey(connection, path);
  const inbox = gitlabRestResourceKey(connection, '/merge_requests');
  const other = gitlabRestResourceKey({ ...connection, id: 'other' }, path);
  queryClient.setQueryData(detail, mr(1));
  for (const key of [list, inbox, other]) queryClient.setQueryData(key, []);
  request
    .mockResolvedValueOnce(
      Response.json(
        [
          { ...mr(1), draft: true },
          { ...mr(2), created_at: boundary },
          { ...mr(3), created_at: after },
          { ...mr(4), state: 'closed' },
          { ...mr(5), state: 'merged' },
          { ...mr(6), created_at: 'invalid' },
          { ...mr(7), created_at: undefined },
          { ...mr(8), project_id: 88 },
          { ...mr(9), iid: -1 },
        ],
        { headers: { 'X-Next-Page': '2' } },
      ),
    )
    .mockResolvedValueOnce(Response.json([mr(10)]))
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json({ ...mr(1), state: 'closed' }))
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json({ ...mr(10), state: 'closed' }));

  expect(await run()).toMatchObject({ closed: 2, failed: false });
  expect(request).toHaveBeenCalledTimes(6);
  for (const page of [1, 2]) {
    const [input, init] = request.mock.calls[page - 1];
    const url = new URL(String(input), 'https://app.example');
    expect(url.pathname).toMatch(/\/projects\/77\/merge_requests$/);
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      state: 'opened',
      scope: 'all',
      created_before: boundary,
      page: String(page),
    });
    expect(init?.cache).toBe('no-store');
  }
  expect(writes().map(([url]) => String(url).split('/').pop())).toEqual([
    '1',
    '10',
  ]);
  for (const [, init] of writes()) {
    expect(JSON.parse(String(init?.body))).toEqual({ state_event: 'close' });
    expect(new Headers(init?.headers).get('PRIVATE-TOKEN')).toBe('token');
  }
  expect(queryClient.getQueryData(detail)).toMatchObject({ state: 'closed' });
  for (const key of [list, inbox])
    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);
  expect(queryClient.getQueryState(other)?.isInvalidated).toBe(false);
});

it('uses the latest opening across event pages and skips MRs closed since the list was fetched', async () => {
  const closed = { id: 1, state: 'closed', created_at: '2026-04-01T05:00:00Z' };
  const reopened = { id: 2, state: 'opened', created_at: before };
  const old = (iid: number) => ({
    ...mr(iid),
    created_at: '2026-03-01T05:00:00Z',
  });
  request
    .mockResolvedValueOnce(Response.json([old(1), old(2), old(3), old(4)]))
    .mockResolvedValueOnce(
      Response.json([closed], { headers: { 'X-Next-Page': '2' } }),
    )
    .mockResolvedValueOnce(
      Response.json([{ ...reopened, created_at: boundary }]),
    )
    .mockResolvedValueOnce(
      Response.json([{ ...reopened, state: 'reopened', created_at: after }]),
    )
    .mockResolvedValueOnce(Response.json([closed]))
    .mockResolvedValueOnce(Response.json([reopened, closed]))
    .mockResolvedValueOnce(Response.json({ ...mr(4), state: 'closed' }));
  expect(await run()).toMatchObject({ closed: 1, failed: false });
  expect(String(request.mock.calls[2][0])).toContain(
    '/merge_requests/1/resource_state_events?',
  );
  expect(String(request.mock.calls[2][0])).toContain('page=2');
  expect(writes()).toHaveLength(1);
  expect(String(writes()[0][0])).toMatch(/merge_requests\/4$/);
});

it('skips unreadable history and continues after a denied write without retrying it', async () => {
  request
    .mockResolvedValueOnce(Response.json([mr(1), mr(2), mr(3), mr(4)]))
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(
      Response.json([{ id: 1, state: 'opened', created_at: 'bad' }]),
    )
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json({ ...mr(4), state: 'closed' }));
  expect(await run()).toMatchObject({ closed: 1, failed: true });
  expect(writes().map(([url]) => String(url).split('/').pop())).toEqual([
    '3',
    '4',
  ]);
});

it('stops the batch when the server rate limits a close', async () => {
  request
    .mockResolvedValueOnce(Response.json([mr(1), mr(2)]))
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(
      new Response(null, { status: 429, headers: { 'Retry-After': '600' } }),
    );
  expect(await run()).toEqual({
    closed: 0,
    failed: true,
    retryAfterMs: 600_000,
  });
  expect(request).toHaveBeenCalledTimes(3);
});
