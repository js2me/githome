import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, it } from 'vitest';
import { localComparePageSize } from '../../../src/shared/lib/local-copies/compare';
import { compareCheckout, compareFile } from './operations';
import { repository } from './test-repository';

const changed = { code: 'checkoutChanged' };

it('compares incoming, direct and outgoing changes without touching staged or local files', async () => {
  const { git, root, commit, write, request, compare, patch } = await repository();
  await write('common', 'base\n');
  const base = commit('common');
  git('switch', '-c', 'feature/second');
  await write('common', 'first\n');
  const first = commit('Первый');
  await write('common', 'second\n');
  const incoming = commit('Second\tline');
  git('switch', 'work');
  await write('local', 'ours\n');
  const local = commit('Local');
  await write('common', 'staged\n');
  git('add', 'common');
  await write('common', 'unstaged\n');
  const index = await readFile(path.join(root, '.git/index'));
  const input = await request('feature/second');
  const result = await compare(input);
  expect(result).toMatchObject({ from: local, to: incoming, base, head: incoming, total: 2 });
  expect(result.commits).toEqual([
    {
      sha: incoming,
      subject: 'Second\tline',
      author: 'Test User',
      date: expect.stringMatching(/^\d{4}-\d\d-\d\dT/),
    },
    { sha: first, subject: 'Первый', author: 'Test User', date: expect.any(String) },
  ]);
  expect(result.files.map((file) => file.path)).toEqual(['common']);
  expect(await patch(input, result.files[0])).toEqual({
    kind: 'text',
    text: '@@ -1 +1 @@\n-base\n+second\n',
  });
  const direct = await compare({ ...input, straight: true });
  expect(direct.base).toBe(local);
  expect(direct.files.map((file) => file.path)).toEqual(['common', 'local']);
  expect(direct.files[1].status).toBe('deleted');
  const outgoing = await compare({ ...input, reverse: true });
  expect(outgoing).toMatchObject({ from: incoming, to: local, base, head: local, total: 1 });
  expect(outgoing.files.map((file) => file.path)).toEqual(['local']);
  expect(await readFile(path.join(root, '.git/index'))).toEqual(index);
  expect(await readFile(path.join(root, 'common'), 'utf8')).toBe('unstaged\n');
});

it('uses the cached upstream, including a differently named tracking branch, and rejects stale refs', async () => {
  const { git, commit, write, request, compare, patch } = await repository();
  const base = commit('Base');
  git('switch', '-c', 'topic');
  await write('incoming', 'upstream');
  const sha = commit('Incoming');
  git('switch', 'work');
  git('remote', 'add', 'origin', 'https://gitlab.example/team/repo.git');
  git('config', 'branch.work.remote', 'origin');
  git('config', 'branch.work.merge', 'refs/heads/release');
  git('update-ref', 'refs/remotes/origin/release', sha);
  const input = await request('topic');
  input.target = { kind: 'upstream', sha };
  const result = await compare(input);
  expect(result.head).toBe(sha);
  expect(result.files[0].path).toBe('incoming');
  git('update-ref', 'refs/remotes/origin/release', base);
  await expect(patch(input, result.files[0])).rejects.toMatchObject(changed);
  await expect(compare(input)).rejects.toMatchObject(changed);
  git('update-ref', '-d', 'refs/remotes/origin/release');
  await expect(compare(input)).rejects.toMatchObject(changed);
});

it('paginates by commit and only allows a commit from the requested page', async () => {
  const { git, commit, write, request, compare, patch } = await repository();
  const base = commit('Base');
  git('switch', '-c', 'topic');
  await write('first', '1\n');
  const first = commit('first');
  for (let i = 0; i < localComparePageSize; i++) git('commit', '-qm', `empty ${i}`, '--allow-empty');
  git('switch', 'work');
  const input = await request('topic');
  const all = await compare(input);
  expect(all.total).toBe(localComparePageSize + 1);
  expect(all.commits).toHaveLength(localComparePageSize);
  await expect(compare({ ...input, commit: first })).rejects.toMatchObject(changed);
  const second = { ...input, page: 2, commit: first };
  const single = await compare(second);
  expect(single).toMatchObject({ total: all.total, base, head: first, commits: [{ sha: first }] });
  expect(await patch(second, single.files[0])).toEqual({ kind: 'text', text: '@@ -0,0 +1 @@\n+1\n' });
  await expect(patch({ ...second, page: 1 }, single.files[0])).rejects.toMatchObject(changed);
  await expect(compare({ ...input, commit: base })).rejects.toMatchObject(changed);
});

it('compares independent histories directly, and the first commit against an empty tree', async () => {
  const { git, write, commit, request, compare, patch } = await repository();
  await write('old', 'gone');
  const local = commit('Old root');
  git('switch', '--orphan', 'unrelated');
  await write('new', 'added');
  const other = commit('New root');
  git('switch', 'work');
  const input = await request('unrelated');
  await expect(compare(input)).rejects.toMatchObject({ code: 'comparisonBase' });
  input.straight = true;
  expect(await compare(input)).toMatchObject({ from: local, to: other, base: local, head: other });
  const single = { ...input, commit: other };
  const files = await compare(single);
  expect(files).toMatchObject({ base: null, head: other, files: [{ path: 'new', status: 'added' }] });
  expect(await patch(single, files.files[0])).toEqual({
    kind: 'text',
    text: '@@ -0,0 +1 @@\n+added\n\\ No newline at end of file\n',
  });
});

it('requires a unique merge base and shows the first-parent patch of a merge', async () => {
  const { git, commit, write, request, compare } = await repository();
  commit('Base');
  git('switch', '-c', 'topic');
  await write('branch', 'branch');
  const right = commit('right');
  git('switch', 'work');
  await write('local', 'local');
  const left = commit('left');
  const one = git('commit-tree', `${left}^{tree}`, '-p', left, '-p', right, '-m', 'merge left');
  const two = git('commit-tree', `${left}^{tree}`, '-p', right, '-p', left, '-m', 'merge right');
  git('update-ref', 'refs/heads/work', one);
  git('update-ref', 'refs/heads/topic', two);
  const input = await request('topic');
  await expect(compare(input)).rejects.toMatchObject({ code: 'comparisonBase' });
  expect((await compare({ ...input, straight: true })).files).toEqual([]);
  const merge = await compare({ ...input, straight: true, commit: two });
  expect(merge).toMatchObject({ base: right, head: two, total: 1 });
  expect(merge.files.map((f) => f.path)).toEqual(['branch', 'local']);
});

it('pins the registered entry, branch, full SHA and page, including another checkout of the same commit', async () => {
  const { git, commit, request, compare, store, entry } = await repository();
  const sha = commit('Base');
  git('branch', 'feature/x');
  git('tag', 'tag');
  git('symbolic-ref', 'refs/heads/symbolic', 'refs/heads/feature/x');
  const input = await request('feature/x');
  expect(await compare(input)).toMatchObject({ files: [], total: 0, commits: [] });
  for (const name of ['feature', 'feature/*', 'tag', 'symbolic', 'work^{commit}', 'work\0', '../x'])
    await expect(compare({ ...input, target: { kind: 'branch', name, sha } })).rejects.toMatchObject(
      changed,
    );
  for (const page of [0, 0.5, -4, Number.MAX_SAFE_INTEGER, Infinity, NaN])
    await expect(compare({ ...input, page })).rejects.toMatchObject(changed);
  await expect(compare({ ...input, commit: 'HEAD' })).rejects.toMatchObject(changed);
  await expect(compareCheckout(store, 'other', input)).rejects.toMatchObject(changed);
  await expect(
    compare({ ...input, expected: { ...input.expected, entry: { ...entry, projectId: 10 } } }),
  ).rejects.toMatchObject(changed);
  git('switch', 'feature/x');
  await expect(compare(input)).rejects.toMatchObject(changed);
});

it('discards a completed file read when the target moved while Git was running', async () => {
  const { git, commit, write, entry, store, request, compare } = await repository();
  const base = commit('Base');
  git('switch', '-c', 'topic');
  await write('new', 'checked');
  commit('Incoming');
  git('switch', 'work');
  const input = await request('topic');
  const { files } = await compare(input);
  let reads = 0;
  const changing = {
    get(id: string) {
      if (++reads === 3) git('update-ref', 'refs/heads/topic', base);
      return store.get(id);
    },
  };
  await expect(compareFile(changing, entry.id, input, files[0])).rejects.toMatchObject(changed);
});
