import { access, chmod, readFile, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { expect, it } from 'vitest';
import type { LocalCompareFile } from '../../../src/shared/lib/local-copies/compare';
import { maxFileBytes } from '../files';
import { repository } from './test-repository';

function fileAt(files: LocalCompareFile[], path: string) {
  const file = files.find((entry) => entry.path === path);
  if (!file) throw new Error(`Missing diff for ${path}`);
  return file;
}

it('reads only the selected rename when the old path now contains other files', async () => {
  const { git, write, commit, request, compare, patch } = await repository();
  const old = 'old name';
  const next = process.platform === 'win32' ? 'new name' : ' -новое\tимя\n:(glob)* ';
  const shared = 'A long common line for rename detection.\n';
  await write(old, `${shared}before\n`);
  commit('base');
  git('switch', '-c', 'feature');
  git('mv', '--', old, next);
  await write(next, `${shared}after\n`);
  await write(`${old}/child`, 'not part of the rename\n');
  commit('Rename and re-use the old path');
  git('switch', 'work');
  const input = await request('feature');
  const result = await compare(input);
  const file = fileAt(result.files, next);
  expect(file).toEqual({
    path: next,
    oldPath: old,
    status: 'renamed',
    a_mode: '100644',
    b_mode: '100644',
  });
  expect(await patch(input, file)).toEqual({
    kind: 'text',
    text: `@@ -1,2 +1,2 @@\n ${shared}-before\n+after\n`,
  });
  const child = fileAt(result.files, `${old}/child`);
  expect(await patch(input, child)).toEqual({
    kind: 'text',
    text: '@@ -0,0 +1 @@\n+not part of the rename\n',
  });
  for (const wrong of [{ path: '../outside' }, { oldPath: 'other' }, { a_mode: '160000' }])
    expect(await patch(input, { ...file, ...wrong })).toEqual({ kind: 'unavailable' });
});

it('reports binary data, empty files, missing final newline, and size limits without embedding patches in the list', async () => {
  const { git, root, write, commit, request, compare, patch } = await repository();
  await write('delete', 'A\r\nB');
  await write('old', 'rename with no edits');
  commit('base');
  git('switch', '-c', 'feature');
  await rm(path.join(root, 'delete'));
  git('mv', 'old', 'new');
  await write('zero', '');
  await write('nul', Buffer.from([0, 1, 2]));
  await write('encoding', Buffer.from([0xfe, 0xff, 0xfe]));
  await write('large', Buffer.alloc(maxFileBytes + 1, 'a'));
  await write('long', 'a\n'.repeat(50_500));
  commit('Changes');
  git('switch', 'work');
  const input = await request('feature');
  const { files } = await compare(input);
  const preview = (name: string) => patch(input, fileAt(files, name));
  expect(files).toHaveLength(7);
  for (const file of files) expect(file).not.toHaveProperty('text');
  expect(await preview('delete')).toEqual({
    kind: 'text',
    text: '@@ -1,2 +0,0 @@\n-A\r\n-B\n\\ No newline at end of file\n',
  });
  for (const name of ['zero', 'new']) expect(await preview(name)).toEqual({ kind: 'text', text: '' });
  for (const name of ['nul', 'encoding']) expect(await preview(name)).toEqual({ kind: 'binary' });
  for (const name of ['long', 'large']) expect(await preview(name)).toEqual({ kind: 'tooLarge' });
});

it('keeps executable mode changes and displays gitlinks without resolving the submodule object', async () => {
  const { git, write, request, compare, patch } = await repository();
  const before = '1'.repeat(40);
  const after = '2'.repeat(40);
  await write('mode', 'unchanged');
  git('add', 'mode');
  git('update-index', '--add', '--cacheinfo', `160000,${before},module`);
  git('commit', '-qm', 'base');
  git('switch', '-c', 'feature');
  git('update-index', '--chmod=+x', 'mode');
  git('update-index', '--cacheinfo', `160000,${after},module`);
  git('commit', '-qm', 'modes');
  const input = { ...(await request('work')), reverse: true };
  const { files } = await compare(input);
  expect(files).toEqual([
    { path: 'mode', status: 'modified', a_mode: '100644', b_mode: '100755' },
    { path: 'module', status: 'modified', a_mode: '160000', b_mode: '160000' },
  ]);
  expect(await patch(input, files[0])).toEqual({ kind: 'text', text: '' });
  expect(await patch(input, files[1])).toEqual({
    kind: 'text',
    text: `@@ -1 +1 @@\n-Subproject commit ${before}\n+Subproject commit ${after}\n`,
  });
});

it('never invokes configured filters, signature checks, external diffs, text converters or checkout hooks', async () => {
  const { git, root, write, commit, request, compare, patch } = await repository();
  await write('.gitattributes', '* diff=review filter=review\n');
  await write('name', 'before\n');
  commit('base');
  git('switch', '-c', 'feature');
  await write('name', 'after\n');
  commit('next');
  git('switch', 'work');
  const marker = path.join(root, '.git', 'called');
  const command = 'echo invoked >> .git/called; exit 1';
  for (const hook of ['post-checkout', 'reference-transaction']) {
    const filename = `.git/hooks/${hook}`;
    await write(filename, `#!/bin/sh\n${command}\n`);
    await chmod(path.join(root, filename), 0o755);
  }
  git('config', 'filter.review.required', 'true');
  git('config', 'log.showSignature', 'true');
  for (const key of [
    'filter.review.clean',
    'filter.review.process',
    'filter.review.smudge',
    'diff.external',
    'diff.review.command',
    'diff.review.textconv',
    'core.fsmonitor',
    'gpg.program',
  ])
    git('config', key, command);
  await write('name', 'dirty worktree\n');
  const input = await request('feature');
  const { files } = await compare(input);
  expect(await patch(input, files[0])).toEqual({ kind: 'text', text: '@@ -1 +1 @@\n-before\n+after\n' });
  expect(await readFile(path.join(root, 'name'), 'utf8')).toBe('dirty worktree\n');
  await expect(access(marker)).rejects.toMatchObject({ code: 'ENOENT' });
});

it('supports SHA-256 repositories and a detached local HEAD', async () => {
  const { git, write, commit, request, compare, patch } = await repository('sha256');
  const base = commit('Base');
  git('switch', '-c', 'feature');
  await write('added', 'sha256\n');
  const target = commit('feature');
  git('switch', '--detach', base);
  const input = await request('feature');
  expect(input.expected.branch).toBeNull();
  expect(target).toHaveLength(64);
  const result = await compare(input);
  expect(result).toMatchObject({ base, head: target, total: 1 });
  expect(await patch(input, result.files[0])).toMatchObject({
    kind: 'text',
    text: expect.stringContaining('+sha256'),
  });
});

it('does not fetch missing blobs in a partial clone or substitute worktree contents', async () => {
  const { root, git, write, commit, request, compare, patch } = await repository();
  await write('shared', 'worktree content');
  commit('Base');
  git('switch', '-c', 'feature');
  await write('shared', 'incoming content');
  commit('Incoming');
  const blob = git('rev-parse', 'HEAD:shared');
  git('switch', 'work');
  git('remote', 'add', 'origin', 'file:///nonexistent-fixture.git');
  git('config', 'remote.origin.promisor', 'true');
  git('config', 'remote.origin.partialCloneFilter', 'blob:none');
  git('config', 'remote.origin.uploadpack', 'echo invoked > .git/fetch-attempt; exit 1');
  const input = await request('feature');
  const object = path.join(root, '.git', 'objects', blob.slice(0, 2), blob.slice(2));
  await rename(object, path.join(root, '.git', 'missing'));
  const { files } = await compare(input);
  expect(files).toHaveLength(1);
  expect(await patch(input, files[0])).toEqual({ kind: 'unavailable' });
  await expect(access(path.join(root, '.git', 'fetch-attempt'))).rejects.toMatchObject({
    code: 'ENOENT',
  });
  await expect(access(path.join(root, '.git', 'FETCH_HEAD'))).rejects.toMatchObject({ code: 'ENOENT' });
});

it('respects binary attributes from the compared trees and ignores uncommitted rules', async () => {
  const { git, write, commit, request, compare, patch } = await repository();
  const base = commit('base');
  git('switch', '-c', 'feature');
  await write('.gitattributes', 'marked -diff\ndriver diff=opaque\n');
  for (const name of ['marked', 'driver', 'plain']) await write(name, `${name}\n`);
  commit('Binary attributes');
  git('switch', 'work');
  git('config', 'diff.opaque.binary', 'true');
  await write('.gitattributes', 'plain -diff\n');
  const input = await request('feature');
  const { files } = await compare(input);
  const preview = (name: string) => patch(input, fileAt(files, name));
  expect(await preview('plain')).toEqual({ kind: 'text', text: '@@ -0,0 +1 @@\n+plain\n' });
  // check-attr --source was added in Git 2.43.
  let supported = false;
  try {
    supported = !!git('check-attr', `--source=${base}`, 'diff', '--', 'marked');
  } catch {}
  for (const name of ['marked', 'driver'])
    expect((await preview(name)).kind).toBe(supported ? 'binary' : 'text');
});

it('reads the symlink blob itself, never its destination', async () => {
  const { git, write, commit, request, compare, patch } = await repository();
  await write('pointer', '../outside');
  commit('Base');
  git('switch', '-c', 'feature');
  const blob = git('rev-parse', 'HEAD:pointer');
  git('update-index', '--add', '--cacheinfo', `120000,${blob},link`);
  git('commit', '-qm', 'symlink');
  const input = { ...(await request('work')), reverse: true };
  const { files } = await compare(input);
  expect(files[0]).toMatchObject({ path: 'link', a_mode: '000000', b_mode: '120000' });
  expect(await patch(input, files[0])).toEqual({
    kind: 'text',
    text: '@@ -0,0 +1 @@\n+../outside\n\\ No newline at end of file\n',
  });
});
