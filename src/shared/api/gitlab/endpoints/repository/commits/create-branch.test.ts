import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBranchFromCommit, validNewBranchName } from './create-branch';

const sha = 'a'.repeat(40);
const branch = 'feature/проверка+1';
const target = {
  projectId: 7,
  connection: {
    id: 'test',
    gitlabUrl: 'https://gitlab.example',
    gitToken: 'mock',
  },
  sha,
};
const signal = new AbortController().signal;
function fixture() {
  const state = {
    project: {
      id: 7,
      archived: false,
      permissions: { project_access: { access_level: 30 } },
    },
    commit: sha,
    status: 404,
    result: { name: branch, commit: { id: sha } },
    code: 201,
    writes: [] as unknown[],
  };
  const fetch = vi.fn<typeof globalThis.fetch>(async (url, options) => {
    const path = String(url).split('/api/v4').at(-1);
    if (options?.method === 'POST') {
      expect(path).toBe('/projects/7/repository/branches');
      state.writes.push(JSON.parse(String(options.body)));
      return Response.json(state.result, { status: state.code });
    }
    expect(options?.cache).toBe('no-store');
    if (path === '/projects/7') return Response.json(state.project);
    if (path === `/projects/7/repository/commits/${sha}?stats=false`)
      return Response.json({ id: state.commit });
    if (
      path === `/projects/7/repository/branches/${encodeURIComponent(branch)}`
    )
      return Response.json({ name: branch }, { status: state.status });
    throw new Error(path);
  });
  vi.stubGlobal('fetch', fetch);
  return { fetch, state };
}
afterEach(() => vi.unstubAllGlobals());

describe('Create branch at an immutable commit', () => {
  it.each([
    '',
    'HEAD',
    '@',
    'feature//test',
    '../main',
    'feature..name',
    'bad tag',
    'abc.lock',
    'branch*',
    sha,
    '/.git',
    '-bad',
    'trailing.',
  ])('blocks invalid name %s', async (name) => {
    const { fetch } = fixture();
    expect(validNewBranchName(name)).toBe(false);
    await expect(
      createBranchFromCommit(target, name, signal),
    ).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });
  it('uses the full SHA and exact branch name after fresh reads', async () => {
    const { state } = fixture();
    await expect(
      createBranchFromCommit(target, branch, signal),
    ).resolves.toMatchObject({ name: branch, commit: { id: sha } });
    expect(state.writes).toEqual([{ branch, ref: sha }]);
  });
  it('rejects a changed project, role or source and avoids duplicate writes', async () => {
    const { state } = fixture();
    state.project.archived = true;
    await expect(
      createBranchFromCommit(target, branch, signal),
    ).rejects.toThrow();
    state.project.archived = false;
    state.project.permissions.project_access.access_level = 20;
    await expect(
      createBranchFromCommit(target, branch, signal),
    ).rejects.toThrow();
    state.project.permissions.project_access.access_level = 30;
    state.project.id = 9;
    await expect(
      createBranchFromCommit(target, branch, signal),
    ).rejects.toThrow();
    state.project.id = 7;
    state.commit = 'b'.repeat(40);
    await expect(
      createBranchFromCommit(target, branch, signal),
    ).rejects.toThrow();
    state.commit = sha;
    state.status = 403;
    await expect(
      createBranchFromCommit(target, branch, signal),
    ).rejects.toThrow();
    state.status = 200;
    await expect(
      createBranchFromCommit(target, branch, signal),
    ).rejects.toMatchObject({ key: 'files.branchExists' });
    expect(state.writes).toEqual([]);
  });
  it('rejects ambiguous results without retrying automatically', async () => {
    const { state } = fixture();
    state.result.name = 'other';
    await expect(
      createBranchFromCommit(target, branch, signal),
    ).rejects.toMatchObject({ key: 'commits.branchUncertain' });
    state.result.name = branch;
    state.result.commit.id = 'b'.repeat(40);
    await expect(
      createBranchFromCommit(target, branch, signal),
    ).rejects.toMatchObject({ key: 'commits.branchUncertain' });
    state.code = 500;
    await expect(
      createBranchFromCommit(target, branch, signal),
    ).rejects.toMatchObject({ key: 'commits.branchUncertain' });
    expect(state.writes).toHaveLength(3);
  });
  it('stops when the page is closed or the SHA cannot be verified', async () => {
    const { fetch } = fixture();
    await expect(
      createBranchFromCommit(target, branch, AbortSignal.abort()),
    ).rejects.toThrow();
    await expect(
      createBranchFromCommit({ ...target, sha: 'main' }, branch, signal),
    ).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });
});
