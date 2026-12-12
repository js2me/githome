import { hashKey, QueryClient, QueryObserver } from '@tanstack/query-core';
import { expect, it, vi } from 'vitest';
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
