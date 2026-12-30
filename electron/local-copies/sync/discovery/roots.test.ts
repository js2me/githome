import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LocalCopyStore } from '../../store';
import { CheckoutBatch } from '../batch';
import { findRoots } from './roots';

let root: string;
let batch: CheckoutBatch;
let store: LocalCopyStore;
const git = (...args: string[]) => execFileSync('git', args, { stdio: 'pipe' });
const init = (dir: string) => {
  git('init', '--template=', '-b', 'main', dir);
  git('-C', dir, 'remote', 'add', 'origin', 'https://git.example/team/repo.git');
  return dir;
};
beforeEach(async () => {
  root = await realpath(await mkdtemp(path.join(tmpdir(), 'githome-directory-')));
  store = new LocalCopyStore(path.join(root, 'saved.json'));
  batch = new CheckoutBatch(store);
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

it('finds immediate and grouped checkouts, skips ignored trees and stops at an existing working tree', async () => {
  const direct = init(path.join(root, 'api'));
  const nested = init(path.join(root, 'team', 'front', 'web'));
  init(path.join(direct, 'vendor-module'));
  init(path.join(root, 'team', 'deep', 'below', 'limit'));
  init(path.join(root, 'node_modules', 'module'));
  init(path.join(root, '.cache', 'backup'));
  await mkdir(path.join(root, 'broken'));
  await writeFile(path.join(root, 'broken', '.git'), 'not a repository');
  const result = await batch.find('active', async () => root);
  expect(result).toMatchObject({ root, limited: false, skipped: 1 });
  expect(result?.checkouts.map((c) => c.entry.path)).toEqual([direct, nested]);
  expect(store.entriesFor('active')).toEqual([]);
  const id = result!.checkouts[1].entry.id;
  await expect(batch.register(id, 71, 'foreign')).rejects.toThrow('checkoutChanged');
  await batch.register(id, 71, 'active');
  expect(JSON.parse(await readFile(path.join(root, 'saved.json'), 'utf8'))).toEqual([
    expect.objectContaining({ projectId: 71, connectionId: 'active', path: nested }),
  ]);
  expect((await findRoots(direct)).paths).toEqual([direct]);
});

it('ignores linked folders, linked markers and loops', async () => {
  const dir = path.join(root, 'selected');
  const linked = path.join(dir, 'linked');
  const other = init(path.join(root, 'elsewhere'));
  await mkdir(linked, { recursive: true });
  await symlink(dir, path.join(dir, 'loop'), 'junction');
  await symlink(other, path.join(dir, 'outside'), 'junction');
  await symlink(path.join(other, '.git'), path.join(linked, '.git'), 'junction');
  expect(await batch.find('active', async () => dir)).toEqual({
    root: dir,
    checkouts: [],
    skipped: 1,
    limited: false,
  });
  expect(store.entriesFor('active')).toEqual([]);
});

it('recognizes a worktree-style .git file, verifies remotes again and invalidates picks on cancellation', async () => {
  const target = path.join(root, 'copy');
  const data = path.join(root, '.private');
  git('init', '--template=', '-b', 'main', '--separate-git-dir', data, target);
  const scan = await batch.find('one', async () => root);
  expect(scan?.checkouts).toHaveLength(1);
  git('-C', target, 'remote', 'add', 'origin', 'https://git.example/other/project.git');
  await expect(batch.register(scan!.checkouts[0].entry.id, 1, 'one')).rejects.toThrow(
    'checkoutChanged',
  );
  const manual = await batch.pick('one', async () => [target]);
  expect(await batch.find('one', async () => undefined)).toBeNull();
  await expect(batch.register(manual[0].entry.id, 1, 'one')).rejects.toThrow('checkoutChanged');
  const choose = vi.fn(async () => target);
  await expect(batch.find('', choose)).rejects.toThrow('gitFailed');
  expect(choose).not.toHaveBeenCalled();
  await expect(batch.find('one', async () => path.join(root, 'missing'))).rejects.toThrow(
    'folderUnavailable',
  );
  expect(store.entriesFor('one')).toEqual([]);
});

it('returns a bounded partial result for a large directory', async () => {
  await Promise.all(
    Array.from({ length: 105 }, (_, i) =>
      mkdir(path.join(root, 'repo-' + i, '.git'), { recursive: true }),
    ),
  );
  const result = await findRoots(root);
  expect(result.limited).toBe(true);
  expect(result.paths).toHaveLength(100);
  expect(new Set(result.paths).size).toBe(100);
});
