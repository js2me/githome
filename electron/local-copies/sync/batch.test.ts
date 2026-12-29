import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LocalCopyStore } from '../store';
import { CheckoutBatch } from './batch';

let root: string;
let store: LocalCopyStore;
let batch: CheckoutBatch;
const repo = (name: string) => {
  const dir = path.join(root, name);
  execFileSync('git', ['init', '--template=', '-b', 'main', dir], {
    stdio: 'pipe',
  });
  execFileSync('git', [
    '-C',
    dir,
    'remote',
    'add',
    'origin',
    `https://gitlab.example/team/${name}.git`,
  ]);
  return dir;
};
beforeEach(async () => {
  root = await realpath(await mkdtemp(path.join(tmpdir(), 'githome-batch-')));
  store = new LocalCopyStore(path.join(root, 'store.json'));
  batch = new CheckoutBatch(store);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(root, { recursive: true, force: true });
});
it('deduplicates roots, skips invalid directories, and saves only explicitly chosen IDs', async () => {
  const a = repo('a'),
    b = repo('b');
  await mkdir(path.join(a, 'nested'));
  const result = await batch.pick('work', async () => [root, a, path.join(a, 'nested'), b]);
  expect(result.map((item) => item.entry)).toEqual(
    ['a', 'b'].map((name) =>
      expect.objectContaining({
        id: expect.any(String),
        connectionId: 'work',
        projectId: 0,
        path: path.join(root, name),
      }),
    ),
  );
  expect(store.entriesFor('work')).toEqual([]);
  const id = result[1].entry.id;
  await expect(batch.register(a, 11, 'work')).rejects.toThrow('checkoutChanged');
  await expect(batch.register(id, 11, 'other')).rejects.toThrow('checkoutChanged');
  for (const invalid of [0, -1, 3.5, NaN, Number.MAX_SAFE_INTEGER + 1])
    await expect(batch.register(id, invalid, 'work')).rejects.toThrow('checkoutChanged');
  const saved = await batch.register(id, 11, 'work');
  expect(saved).toMatchObject({ path: b, projectId: 11, connectionId: 'work' });
  expect(saved.id).not.toBe(id);
  await expect(batch.register(id, 12, 'work')).rejects.toThrow('checkoutChanged');
  expect(new LocalCopyStore(path.join(root, 'store.json')).entriesFor('work')).toEqual([saved]);
});
it('rejects all-invalid selections and invalidates earlier selections on cancellation', async () => {
  await expect(batch.pick('work', async () => [root])).rejects.toThrow('notRepository');
  const choose = vi.fn(async () => [repo('a')]);
  await expect(batch.pick('', choose)).rejects.toThrow();
  expect(choose).not.toHaveBeenCalled();
  const [checkout] = await batch.pick('work', choose);
  expect(await batch.pick('work', async () => [])).toEqual([]);
  await expect(batch.register(checkout.entry.id, 11, 'work')).rejects.toThrow('checkoutChanged');
  expect(store.entriesFor('work')).toEqual([]);
});
it('re-inspects the repository and expires pending IDs', async () => {
  const a = repo('a');
  const [changed, expired] = await batch.pick('work', async () => [a, repo('b')]);
  execFileSync('git', ['-C', a, 'remote', 'set-url', 'origin', 'https://example.org/wrong.git']);
  await expect(batch.register(changed.entry.id, 11, 'work')).rejects.toThrow('checkoutChanged');
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 60 * 60_000);
  await expect(batch.register(expired.entry.id, 11, 'work')).rejects.toThrow('checkoutChanged');
  expect(store.entriesFor('work')).toEqual([]);
});
it('consumes a pending ID once even under parallel registration', async () => {
  const [checkout] = await batch.pick('work', async () => [repo('a')]);
  const results = await Promise.allSettled(
    [11, 12].map((id) => batch.register(checkout.entry.id, id, 'work')),
  );
  expect(results.map((item) => item.status).sort()).toEqual(['fulfilled', 'rejected']);
  expect(store.entriesFor('work')).toHaveLength(1);
});
