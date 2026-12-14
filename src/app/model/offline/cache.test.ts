import { hashKey, QueryClient, QueryObserver } from '@tanstack/query-core';
import { expect, it, vi } from 'vitest';
import {
  mergeRequestChangesKey,
  mergeRequestDiffScope,
} from '@/shared/api/gitlab/queries/merge-requests/diff-key';
import { connectCache } from './cache';
import type { Snapshot } from './database';
import { accountScope, queryScope } from './scope';

const account = {
  id: 'work',
  gitlabUrl: 'https://gitlab.example',
  gitToken: 'secret',
};
const scope = accountScope(account);
const identity = [account.id, account.gitlabUrl, null];
const key = [
  'gitlab-rest',
  ...identity,
  '/projects/1/merge_requests',
  'infinite',
  null,
];
const scopes = new Set([scope]);

it('restores pages after a restart and garbage collection, preserving the server timestamp', () => {
  const disk = new Map<string, Snapshot>();
  const write = (hash: string, entry?: Snapshot) =>
    entry ? disk.set(hash, structuredClone(entry)) : disk.delete(hash);
  const client = new QueryClient();
  const data = { pages: [{ items: [1] }, { items: [2] }], pageParams: [1, 2] };
  const updatedAt = Date.now() - 5000;
  const first = connectCache(client, [], write, scopes);
  client.setQueryData(key, data, { updatedAt });
  first.dispose();
  client.clear();

  const second = connectCache(client, [...disk.values()], write, scopes);
  for (let i = 0; i < 2; i++) {
    const result = new QueryObserver(client, {
      queryKey: key,
    }).getCurrentResult();
    expect(result.data).toEqual(data);
    expect(result.dataUpdatedAt).toBe(updatedAt);
    expect(result.isFetched).toBe(true);
    client.clear();
  }
  second.dispose();
});

it('reconciles slow startup with paused, failed and successful reads without overwriting live data', () => {
  const client = new QueryClient();
  const disk = new Map<string, Snapshot>();
  const write = (hash: string, entry?: Snapshot) =>
    entry ? disk.set(hash, structuredClone(entry)) : disk.delete(hash);
  const keys = ['paused', 'failed', 'success', 'denied'].map((path) => [
    'gitlab-rest',
    ...identity,
    path,
  ]);
  const first = connectCache(client, [], write, scopes);
  for (const key of keys)
    client.setQueryData(key, 'saved', { updatedAt: Date.now() - 10_000 });
  first.dispose();
  client.clear();
  const [paused, failed, success, denied] = keys.map((queryKey) =>
    client.getQueryCache().build(client, { queryKey }),
  );
  paused.setState({ fetchStatus: 'paused' });
  const error = new TypeError('Failed to fetch');
  failed.setState({ status: 'error', error });
  denied.setState({
    status: 'error',
    error: Object.assign(new Error(), { status: 403 }),
  });
  client.setQueryData(success.queryKey, 'live');
  const restored = connectCache(client, [...disk.values()], write, scopes);
  expect(paused.state).toMatchObject({
    status: 'success',
    data: 'saved',
    fetchStatus: 'paused',
  });
  expect(failed.state).toMatchObject({ data: 'saved', error, status: 'error' });
  expect(denied.state.data).toBeUndefined();
  expect(success.state.data).toBe('live');
  expect(disk.get(success.queryHash)?.data).toBe('live');
  client.setQueryData(failed.queryKey, 'reconnected');
  expect(disk.get(failed.queryHash)?.data).toBe('reconnected');
  restored.dispose();
});

it('ignores private fetch keys, incomplete patches and late responses after credential rotation', () => {
  const client = new QueryClient();
  const write = vi.fn();
  const cache = connectCache(client, [], write, scopes);
  const diff = ['merge-request-changes', ...identity, 'revision'];
  client.setQueryData(
    ['fetch', { headers: { Authorization: account.gitToken } }],
    1,
  );
  client.setQueryData(diff, { complete: false });
  expect(write).not.toHaveBeenCalled();
  client.setQueryData(diff, { complete: true });
  expect(write).toHaveBeenCalledOnce();
  expect(JSON.stringify(write.mock.calls)).not.toContain(account.gitToken);
  cache.updateScopes(
    new Set([accountScope({ ...account, credentialsRevision: 'new' })]),
  );
  expect(write).toHaveBeenLastCalledWith(hashKey(diff));
  client.setQueryData(key, 'late');
  expect(write).toHaveBeenCalledTimes(2);
  cache.dispose();
});

it('drops expired, removed-account and oldest over-budget snapshots', () => {
  const entry = (hash: string, age: number): Snapshot => ({
    hash,
    scope,
    updatedAt: Date.now() - age,
    data: 'data',
    size: 50,
  });
  const write = vi.fn();
  connectCache(
    new QueryClient(),
    [
      entry('new', 0),
      entry('expired', 31 * 86400_000),
      entry('old', 500),
      { ...entry('removed', 100), scope: 'removed' },
    ],
    write,
    scopes,
    75,
  ).dispose();
  expect(write.mock.calls).toEqual([['expired'], ['removed'], ['old']]);
});

it('isolates cloud accounts and repository files', () => {
  const cloud = { id: 'work', provider: 'github' as const, gitToken: 'secret' };
  const forge = ['forge', 'github', 'work', null, 'repositories'];
  expect(queryScope(forge)).toBe(accountScope(cloud));
  expect(queryScope(['repository-files', ...forge])).toBe(accountScope(cloud));
  expect(queryScope(['repository-files', 'gitlab', ...identity])).toBe(scope);
  expect(queryScope(forge)).not.toBe(scope);
});

it('finds the most recent complete latest diff across restarts without crossing accounts, MRs or versions', () => {
  const client = new QueryClient();
  const disk = new Map<string, Snapshot>();
  const write = (hash: string, entry?: Snapshot) =>
    entry ? disk.set(hash, structuredClone(entry)) : disk.delete(hash);
  const mr = mergeRequestDiffScope(account, 1, 42);
  const other = mergeRequestDiffScope(account, 2, 42);
  const revision = (scope: string, head: string) =>
    JSON.stringify([
      scope,
      ['latest', JSON.stringify(['base', 'start', head])],
    ]);
  const save = (key: string, ago: number, complete = true) =>
    client.setQueryData(
      mergeRequestChangesKey(account, key),
      { changes: [{ diff: key }], complete },
      { updatedAt: Date.now() - ago },
    );
  const first = connectCache(client, [], write, scopes);
  const latest = revision(mr, 'current');
  save(revision(mr, 'old'), 4000);
  save(latest, 3000);
  save(revision(mr, 'incomplete'), 2000, false);
  save(JSON.stringify([mr, ['version', 19]]), 1000);
  save(revision(other, 'other'), 0);
  first.dispose();
  client.clear();

  const restored = connectCache(
    client,
    [...disk.values()].reverse(),
    write,
    scopes,
  );
  expect(restored.latestDiff(mr)).toEqual({
    scope: mr,
    revision: latest,
    headRef: 'current',
    baseRef: 'base',
    complete: true,
    changes: [{ diff: latest }],
  });
  expect(restored.latestDiff(mergeRequestDiffScope(account, 1, 43))).toBeNull();
  const rotated = { ...account, credentialsRevision: 'changed' };
  expect(restored.latestDiff(mergeRequestDiffScope(rotated, 1, 42))).toBeNull();
  expect(client.getQueryCache().getAll()).toHaveLength(0);
  restored.updateScopes(new Set([accountScope(rotated)]));
  expect(restored.latestDiff(mr)).toBeNull();
  restored.dispose();
});

it('identifies SHA-only revisions and never treats the update date as a file ref', () => {
  const client = new QueryClient();
  const cache = connectCache(client, [], vi.fn(), scopes);
  const mr = mergeRequestDiffScope(account, 1, 42);
  const save = (head: string) =>
    client.setQueryData(
      mergeRequestChangesKey(account, JSON.stringify([mr, ['latest', head]])),
      { changes: [], complete: true },
    );
  const sha = 'a'.repeat(40);
  save(sha);
  expect(cache.latestDiff(mr)?.headRef).toBe(sha);
  save('2026-12-01T10:00:00Z');
  expect(cache.latestDiff(mr)?.headRef).toBeUndefined();
  cache.dispose();
});
