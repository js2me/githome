import { beforeEach, expect, it, vi } from 'vitest';
import { GitLabApiError } from '@/shared/api/gitlab/client';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';
import {
  BulkBlocked,
  type BulkScope,
  readBulkRequest,
  writeBulkFields,
  writeBulkSubscription,
} from '@/shared/api/gitlab/endpoints/merge-requests/bulk/edit';
import { emptyDraft } from './plan';
import { BulkQueue } from './queue';

vi.mock(
  '@/shared/api/gitlab/endpoints/merge-requests/bulk/edit',
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import('@/shared/api/gitlab/endpoints/merge-requests/bulk/edit')
    >()),
    readBulkRequest: vi.fn(),
    writeBulkFields: vi.fn(),
    writeBulkSubscription: vi.fn(),
  }),
);
const rows: GitLabMergeRequestDC[] = [1, 2, 3].map((iid) => ({
  id: iid + 10,
  iid,
  project_id: 7,
  title: `Request ${iid}`,
  state: 'opened',
  source_branch: 'topic',
  target_branch: 'main',
  updated_at: '2026-12-30',
  web_url: 'https://example.test',
  subscribed: false,
}));
const draft = { ...emptyDraft(), state: 'close' as const };
const read = vi.mocked(readBulkRequest);
const put = vi.mocked(writeBulkFields);
const post = vi.mocked(writeBulkSubscription);
const detail = vi.fn();
const lists = vi.fn();
let scope: BulkScope;
let queue: BulkQueue;
let lifetime: AbortController;
const statuses = () => queue.rows.map((row) => row.status);

beforeEach(() => {
  vi.resetAllMocks();
  lifetime = new AbortController();
  scope = {
    project: {
      id: 7,
      path_with_namespace: 'team/repo',
      name: 'repo',
      web_url: 'https://example.test/team/repo',
    },
    connection: {
      id: 'test',
      gitlabUrl: 'https://example.test',
      gitToken: 'private-fixture',
    },
  };
  read.mockImplementation(async (_scope, expected) => expected);
  put.mockImplementation(async (_scope, iid) => ({
    ...rows[iid - 1],
    state: 'closed',
  }));
  post.mockImplementation(async (_scope, iid, subscribe) => ({
    ...rows[iid - 1],
    subscribed: subscribe,
  }));
  queue = new BulkQueue(() => scope, lifetime.signal, detail, lists);
});

it('does not preview an empty choice, write automatically or apply twice', async () => {
  await queue.preview(rows, emptyDraft());
  expect(read).not.toHaveBeenCalled();
  await queue.apply();
  expect(put).not.toHaveBeenCalled();
  await queue.preview(rows, draft);
  expect(statuses()).toEqual(['ready', 'ready', 'ready']);
  expect(put).not.toHaveBeenCalled();
  expect(post).not.toHaveBeenCalled();
  await Promise.all([queue.apply(), queue.apply()]);
  expect(read.mock.calls.map((call) => call[3])).toEqual([
    false,
    false,
    false,
    true,
    true,
    true,
  ]);
  expect(put.mock.calls.map((call) => call[1])).toEqual([1, 2, 3]);
  expect(detail).toHaveBeenCalledTimes(3);
  expect(lists).toHaveBeenCalledOnce();
  expect(queue.counts).toEqual({ saved: 3, skipped: 0, failed: 0 });
});

it('guards both permission checks and never writes a row rejected at either step', async () => {
  read.mockRejectedValueOnce(new BulkBlocked('denied'));
  await queue.preview(rows, draft);
  read.mockRejectedValueOnce(new BulkBlocked('stale'));
  await queue.apply();
  expect(statuses()).toEqual(['denied', 'stale', 'saved']);
  expect(put).toHaveBeenCalledExactlyOnceWith(
    scope,
    3,
    { state_event: 'close' },
    lifetime.signal,
  );
  expect(queue.counts).toEqual({ saved: 1, skipped: 2, failed: 0 });
});

it('finishes the active request and stops before starting another', async () => {
  await queue.preview(rows, draft);
  put.mockImplementationOnce(async () => {
    queue.stop();
    return { ...rows[0], state: 'closed' };
  });
  await queue.apply();
  expect(statuses()).toEqual(['saved', 'stopped', 'stopped']);
  expect(put).toHaveBeenCalledOnce();
  expect(read).toHaveBeenCalledTimes(4);
  expect(queue.done).toBe(1);
  expect(queue.total).toBe(3);
});

it.each([
  [401, 'denied'],
  [429, 'limit'],
] as const)(
  'pauses on a %i from the REST or GraphQL API',
  async (code, status) => {
    await queue.preview(rows, draft);
    read.mockRejectedValueOnce(Object.assign(new Error(), { status: code }));
    await queue.apply();
    expect(statuses()).toEqual([status, 'stopped', 'stopped']);
    expect(put).not.toHaveBeenCalled();
    expect(lists).not.toHaveBeenCalled();
  },
);

it('does not proceed after an account switch or after the dialog unmounts', async () => {
  await queue.preview(rows, draft);
  scope.connection.credentialsRevision = 'another-account';
  await queue.apply();
  expect(statuses()).toEqual(['stale', 'stale', 'stale']);
  expect(put).not.toHaveBeenCalled();
  expect(read).toHaveBeenCalledTimes(3);
});

it('checks an unmount that happens during the last read', async () => {
  await queue.preview(rows, draft);
  read.mockImplementationOnce(async () => {
    lifetime.abort();
    return rows[0];
  });
  await queue.apply();
  expect(put).not.toHaveBeenCalled();
  expect(read).toHaveBeenCalledTimes(4);
});

it('requires confirmation of the new fields before following with a subscription', async () => {
  await queue.preview(rows, { ...draft, subscription: 'subscribe' });
  put
    .mockResolvedValueOnce({ ...rows[0], id: 999, state: 'closed' })
    .mockResolvedValueOnce(rows[1])
    .mockResolvedValueOnce({
      ...rows[2],
      state: 'closed',
      subscribed: undefined,
    });
  await queue.apply();
  expect(statuses()).toEqual(['uncertain', 'uncertain', 'saved']);
  expect(read.mock.calls.at(-1)?.[1]).toEqual({
    ...rows[2],
    state: 'closed',
    subscribed: false,
  });
  expect(post).toHaveBeenCalledExactlyOnceWith(scope, 3, true, lifetime.signal);
});

it('distinguishes rejected, partially applied and unconfirmed changes', async () => {
  await queue.preview(rows, { ...draft, subscription: 'subscribe' });
  put.mockRejectedValueOnce(new GitLabApiError(422));
  post.mockRejectedValueOnce(new GitLabApiError(403));
  put
    .mockResolvedValueOnce({ ...rows[1], state: 'closed' })
    .mockRejectedValueOnce(new Error('offline'));
  await queue.apply();
  expect(statuses()).toEqual(['rejected', 'partial', 'uncertain']);
  expect(queue.counts).toEqual({ saved: 0, skipped: 0, failed: 3 });
  expect(post).toHaveBeenCalledOnce();
  expect(lists).toHaveBeenCalledOnce();
});

it('discards stale previews when returning to the editor', async () => {
  await queue.preview(rows, draft);
  queue.back();
  await queue.apply();
  expect(put).not.toHaveBeenCalled();
  await queue.preview(rows.slice(0, 1), {
    ...emptyDraft(),
    subscription: 'subscribe',
  });
  await queue.apply();
  expect(put).not.toHaveBeenCalled();
  expect(post).toHaveBeenCalledExactlyOnceWith(scope, 1, true, lifetime.signal);
});
