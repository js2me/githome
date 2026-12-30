import { expect, it, vi } from 'vitest';
import type { SettingsStore } from '@/shared/lib/gitlab/connection/settings';
import type { GitSnapshot } from '@/shared/lib/local-copies/sync';
import { matchesFilter } from '../list';
import { type CopyRow, canPull } from '../overview';
import { currentBatch, PullBatch, verifiedCheckout } from './batch';

function fixture() {
  const account = {
    id: 'a',
    gitlabUrl: 'https://example.org',
    credentialsRevision: 'rev1',
  };
  const settings = {
    activeConnection: account,
    connections: [account],
  } as unknown as SettingsStore;
  const entry = {
    id: 'one',
    connectionId: 'a',
    projectId: 10,
    path: '/work/one',
  };
  const checkout = {
    entry,
    head: 'abc',
    branch: 'main',
    remotes: [
      {
        name: 'origin',
        transport: 'web' as const,
        host: 'git.example.org',
        path: 'team/demo',
      },
    ],
    tracking: { remote: 'origin', branch: 'main' },
  };
  const snapshot: GitSnapshot = {
    checkout,
    dirty: false,
    latest: 'test',
    branches: [],
    upstream: { ahead: 0, behind: 1, sha: 'abc2', incoming: [] },
  };
  const updated = {
    ...snapshot,
    checkout: { ...checkout, head: 'abc2' },
    upstream: { ...snapshot.upstream!, behind: 0 },
  };
  const row: CopyRow = {
    entry,
    snapshot,
    fetched: 'now',
    defaultBranch: 'main',
  };
  return { settings, account, row, snapshot, updated };
}

it('invalidates verification if checkout or upstream changes during branch cleanup', () => {
  const { row, snapshot, updated } = fixture();
  expect(verifiedCheckout(row, snapshot)).toBe(true);
  expect(verifiedCheckout(row, updated)).toBe(false);
  expect(verifiedCheckout(row, updated, true)).toBe(true);
  expect(
    verifiedCheckout(row, {
      ...snapshot,
      upstream: { ...snapshot.upstream!, sha: 'different' },
    }),
  ).toBe(false);
  expect(
    verifiedCheckout(row, {
      ...snapshot,
      checkout: { ...snapshot.checkout, branch: 'other' },
    }),
  ).toBe(false);
});

it('stops dispatching queued updates if the account credentials change', async () => {
  const { settings, account, row, updated } = fixture();
  const gate = Promise.withResolvers<void>();
  const sync = vi.fn(async () => {
    await gate.promise;
    return { ok: true as const, value: updated };
  });
  const job = new PullBatch(
    settings,
    Array.from({ length: 8 }, () => row),
    sync,
  );
  expect(currentBatch(settings)).toBe(job);
  expect(sync).toHaveBeenCalledTimes(3);
  account.credentialsRevision = 'rev2';
  expect(currentBatch(settings)).toBeNull();
  gate.resolve();
  expect((await job.done).filter((result) => result.error)).toHaveLength(5);
  expect(sync).toHaveBeenCalledTimes(3);
});

it('retains the completed report for the returning tab and rejects stale snapshots', async () => {
  const { row, snapshot, settings } = fixture();
  const job = new PullBatch(settings, [row], async () => ({
    ok: true,
    value: snapshot,
  }));
  const [result] = await job.done;
  expect(result.error).toBeTruthy();
  expect(result.fetched).toBeUndefined();
  expect(currentBatch(settings)).toBe(job);
  job.acknowledge();
  expect(currentBatch(settings)).toBeNull();
});

it('keeps a refused filter checkout visible in Incoming without making it eligible again', async () => {
  const { row, settings } = fixture();
  const job = new PullBatch(settings, [row], async () => ({
    ok: false,
    error: 'checkoutFilter',
  }));
  const [failed] = await job.done;
  expect(failed.error).toContain('Git LFS');
  expect(matchesFilter(failed, 'incoming')).toBe(true);
  expect(matchesFilter(failed, 'attention')).toBe(true);
  expect(failed.fetched).toBeUndefined();
  expect(canPull(failed)).toBe(false);
  const retry = vi.fn();
  await new PullBatch(settings, [failed], retry).done;
  expect(retry).not.toHaveBeenCalled();
});
