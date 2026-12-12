import { mkdir, mkdtemp, readFile, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { LocalCloneRequest } from '../../../src/shared/lib/local-copies/clone';
import { GitError, runGit } from '../../ai/workspace/git';
import { cloneRepository, resolveClone } from './clone';
import { canonicalDirectory, CloneDirectory } from './directory';

vi.mock('../../ai/workspace/git', { spy: true });

const request: LocalCloneRequest = {
  connectionId: 'test-account',
  projectId: 37,
  gitlabUrl: 'https://gitlab.example:8443/gitlab/',
  projectPath: 'team/product',
  token: 'test-fixture',
};

let temporary: string;
let root: string;

beforeEach(async () => {
  temporary = await mkdtemp(path.join(tmpdir(), 'githome-clone-'));
  root = await canonicalDirectory(temporary);
  vi.mocked(runGit).mockReset();
});

afterEach(async () => {
  await rm(temporary, { recursive: true, force: true });
});

it('preserves the GitLab prefix and keeps MR clones in separate directories', () => {
  expect(resolveClone(request)).toEqual({
    url: 'https://gitlab.example:8443/gitlab/team/product.git',
    destination: ['gitlab.example_8443', 'team', 'product'],
    branch: undefined,
  });
  expect(resolveClone({ ...request, mergeRequest: { branch: 'feature/ui', iid: 42 } })).toMatchObject({
    destination: ['gitlab.example_8443', 'team', 'product-mr-37-42'],
    branch: 'feature/ui',
  });
  expect(() => resolveClone({ ...request, gitlabUrl: 'http://gitlab.example' })).toThrow('cloneHttps');
  expect(() => resolveClone({ ...request, projectPath: '../product' })).toThrow('cloneFailed');
});

it('reserves a clone directory without overwriting it and passes credentials separately', async () => {
  vi.mocked(runGit).mockResolvedValue('');
  const target = await cloneRepository(root, { ...request, mergeRequest: { branch: 'feature/ui', iid: 42 } });
  expect(target).toBe(path.join(root, 'gitlab.example_8443', 'team', 'product-mr-37-42'));
  expect(runGit).toHaveBeenCalledWith(expect.arrayContaining([
    'clone', '--branch=feature/ui', 'https://gitlab.example:8443/gitlab/team/product.git', target,
  ]), expect.objectContaining({ credentials: { username: 'oauth2', token: request.token } }));
  expect(vi.mocked(runGit).mock.calls[0][0].join(' ')).not.toContain(request.token);
  await writeFile(path.join(target, 'keep.txt'), 'existing');
  await expect(cloneRepository(root, { ...request, mergeRequest: { branch: 'feature/ui', iid: 42 } }))
    .rejects.toMatchObject({ code: 'cloneExists' });
  expect(await readFile(path.join(target, 'keep.txt'), 'utf8')).toBe('existing');
  expect(runGit).toHaveBeenCalledTimes(1);
});

it('clears an empty reservation after a Git failure and supports retry', async () => {
  vi.mocked(runGit).mockRejectedValueOnce(new GitError('failed')).mockResolvedValueOnce('');
  await expect(cloneRepository(root, request)).rejects.toMatchObject({ code: 'cloneFailed' });
  const target = path.join(root, 'gitlab.example_8443', 'team', 'product');
  await expect(stat(target)).rejects.toMatchObject({ code: 'ENOENT' });
  await expect(cloneRepository(root, request)).resolves.toBe(target);
});

it.skipIf(process.platform === 'win32')('does not cross a symlink in a clone destination', async () => {
  const other = path.join(root, 'other');
  await mkdir(other);
  await symlink(other, path.join(root, 'gitlab.example_8443'));
  await expect(cloneRepository(root, request)).rejects.toMatchObject({ code: 'folderUnavailable' });
  expect(runGit).not.toHaveBeenCalled();
});

it('persists the chosen repository folder for later use', async () => {
  const file = path.join(root, 'clone-directory.json');
  const store = new CloneDirectory(file);
  expect(store.get()).toBeNull();
  await expect(store.set(root)).resolves.toBe(root);
  expect(new CloneDirectory(file).get()).toBe(root);
});
