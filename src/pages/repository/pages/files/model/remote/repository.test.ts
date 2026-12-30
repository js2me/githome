import { afterEach, describe, expect, it, vi } from 'vitest';
import { gitlabFilesSource } from '@/shared/lib/repository-files/gitlab';
import { BranchBrowser, preferredBranchIndex } from './branches';
import { changedLines, decodeContent, encodeUpload, fileAction } from './edit';
import { RemoteRepository, repositoryAccess } from './repository';

const connection = {
  id: 'test',
  gitlabUrl: 'https://gitlab.example',
  gitToken: 'test',
};
const signal = new AbortController().signal;
const repo = new RemoteRepository(connection, 42, signal);
const source = gitlabFilesSource(connection, 42);
const fetchMock = () => {
  const fetch = vi.fn<typeof globalThis.fetch>();
  vi.stubGlobal('fetch', fetch);
  return fetch;
};
afterEach(() => vi.unstubAllGlobals());

describe('GitLab remote branches', () => {
  it('respects archive and known read-only roles without blocking custom grants or a developer on protected main', () => {
    const grants = (access_level: number, member_role_id?: number) => ({
      permissions: { group_access: { access_level, member_role_id } },
    });
    const locked = [{ name: 'main', protected: true, can_push: false }];
    const denied = { write: false, protect: false };
    expect(
      repositoryAccess({ ...grants(50), archived: true }, [
        { name: 'main', can_push: true },
      ]),
    ).toEqual(denied);
    expect(repositoryAccess(grants(10), locked)).toEqual(denied);
    expect(repositoryAccess(grants(20), locked)).toEqual(denied);
    expect(repositoryAccess(grants(30), locked)).toEqual({
      write: true,
      protect: false,
    });
    for (const access of [{}, grants(10, 9), grants(40)])
      expect(repositoryAccess(access, locked)).toEqual({
        write: true,
        protect: true,
      });
  });
  it('prefers an exact branch name to a recent substring and respects case', () => {
    const rows = [{ name: 'feature/dev' }, { name: 'DEV' }, { name: 'dev' }];
    expect(preferredBranchIndex(rows, ' dev ')).toBe(2);
    expect(preferredBranchIndex(rows, 'DEV')).toBe(1);
    expect(preferredBranchIndex(rows, 'Dev')).toBe(1);
    expect(preferredBranchIndex(rows, 'de')).toBe(0);
  });
  it('filters and sorts without changing the branch picker order', () => {
    const browser = new BranchBrowser();
    const commit = {
      id: 'abc',
      short_id: 'abc',
      title: 'Message',
      author_name: 'Test',
      committed_date: '2026-01-02T00:00:00Z',
    };
    const branches = [
      { name: 'main', protected: true },
      {
        name: 'fix/1',
        merged: true,
        commit: { ...commit, committed_date: '2026-01-01T00:00:00Z' },
      },
      { name: 'fix/2', commit },
    ];
    browser.setSearch(' Fix/ ');
    expect(browser.list(branches).map((branch) => branch.name)).toEqual([
      'fix/2',
      'fix/1',
    ]);
    browser.setRecent(false);
    expect(browser.list(branches).map((branch) => branch.name)).toEqual([
      'fix/1',
      'fix/2',
    ]);
    browser.setFilter('merged');
    expect(browser.list(branches)).toEqual([branches[1]]);
    browser.setFilter('protected');
    expect(browser.list(branches)).toEqual([]);
    browser.setSearch('');
    expect(browser.list(branches)).toEqual([branches[0]]);
    expect(branches.map((branch) => branch.name)).toEqual([
      'main',
      'fix/1',
      'fix/2',
    ]);
  });
  it('paginates branches and folders by name and path, not blob hash', async () => {
    const fetch = fetchMock();
    const page = (name: string, next: string) =>
      Response.json([{ id: 'same-sha', name, path: `folder/${name}` }], {
        headers: { 'X-Next-Page': next },
      });
    fetch
      .mockResolvedValueOnce(page('dev', '2'))
      .mockResolvedValueOnce(page('main', ''))
      .mockResolvedValueOnce(page('a', '2'))
      .mockResolvedValueOnce(page('b', ''));
    expect(
      (await source.loadBranches(signal)).map((item) => item.name),
    ).toEqual(['dev', 'main']);
    expect(
      (await source.loadFolder('feature/x', 'folder', signal)).map(
        (item) => item.path,
      ),
    ).toEqual(['folder/a', 'folder/b']);
    expect(String(fetch.mock.calls[3][0])).toContain('page=2');
  });
  it('sends an explicit ref and escapes slashes when deleting', async () => {
    const created = { name: 'feature/x', commit: { id: 'abc123' } };
    const fetch = fetchMock()
      .mockResolvedValueOnce(Response.json(created))
      .mockResolvedValueOnce(Response.json(created))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const branch = await repo.createBranch('feature/x', 'abc123');
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({
      branch: 'feature/x',
      ref: 'abc123',
    });
    await repo.deleteBranch(branch, 'main');
    expect(fetch.mock.calls[1]).toEqual([
      expect.stringContaining('/branches/feature%2Fx'),
      expect.objectContaining({ cache: 'no-store' }),
    ]);
    expect(fetch.mock.calls[2]).toEqual([
      expect.stringContaining('/branches/feature%2Fx'),
      expect.objectContaining({ method: 'DELETE' }),
    ]);
  });
  it('does not delete a branch that has advanced or become protected since confirmation', async () => {
    const initial = { name: 'topic', commit: { id: 'before' } };
    const fetch = fetchMock()
      .mockResolvedValueOnce(Response.json(initial))
      .mockResolvedValueOnce(
        Response.json({ ...initial, commit: { id: 'after' } }),
      )
      .mockResolvedValueOnce(Response.json({ ...initial, protected: true }));
    const branch = await repo.createBranch('topic', 'before');
    await expect(repo.deleteBranch(branch, 'main')).rejects.toMatchObject({
      key: 'protection.changed',
    });
    await expect(repo.deleteBranch(branch, 'main')).rejects.toMatchObject({
      key: 'protection.changed',
    });
    expect(
      fetch.mock.calls.some(([, options]) => options?.method === 'DELETE'),
    ).toBe(false);
  });
  it('refuses default and protected branches before sending any request', async () => {
    const fetch = fetchMock();
    for (const branch of [
      { name: 'main' },
      { name: 'dev', default: true },
      { name: 'dev', protected: true },
      { name: '..' },
    ])
      await expect(repo.deleteBranch(branch, 'main')).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });
  it('protects an existing branch with maintainer-level access and no force-push', async () => {
    const fetch = fetchMock()
      .mockResolvedValueOnce(Response.json({ name: 'feature/x' }))
      .mockResolvedValueOnce(Response.json({ name: 'feature/x' }));
    await repo.setProtection('feature/x', true);
    expect(fetch.mock.calls[1][0]).toContain('/projects/42/protected_branches');
    expect(JSON.parse(String(fetch.mock.calls[1][1]?.body))).toEqual({
      name: 'feature/x',
      merge_access_level: 40,
      push_access_level: 40,
      allow_force_push: false,
    });
  });
  it('never removes wildcard or inherited protection from a branch action', async () => {
    const fetch = fetchMock()
      .mockResolvedValueOnce(Response.json([{ name: 'feature/*' }]))
      .mockResolvedValueOnce(
        Response.json([{ name: 'feature/x', inherited: true }]),
      )
      .mockResolvedValueOnce(Response.json([{ name: 'feature/x' }]))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(repo.setProtection('feature/*', false)).rejects.toThrow();
    await expect(repo.setProtection('feature/x', false)).rejects.toThrow();
    await expect(repo.setProtection('feature/x', false)).rejects.toThrow();
    await repo.setProtection('feature/x', false);
    expect(
      fetch.mock.calls.filter(([, options]) => options?.method === 'DELETE'),
    ).toEqual([
      [
        expect.stringContaining('/protected_branches/feature%2Fx'),
        expect.anything(),
      ],
    ]);
  });
  it('exposes GitLab deletion failures', async () => {
    fetchMock().mockResolvedValueOnce(
      new Response('not permitted', { status: 403 }),
    );
    await expect(repo.deleteMerged()).rejects.toThrow(/403/);
  });
});
describe('GitLab file changes', () => {
  it('previews inserted and removed lines and bounds large diffs', () => {
    expect(changedLines('old\n', 'new\n')).toEqual([
      '@@ -1,1 +1,1 @@',
      '-old',
      '+new',
    ]);
    expect(changedLines('same', 'same')).toEqual([]);
    expect(changedLines('', 'x'.repeat(2_000_001))).toBeUndefined();
    expect(changedLines('', 'x\n'.repeat(10_001))).toBeUndefined();
  });
  const snapshot = { content: btoa('a\r\nb\r\n'), last_commit_id: 'abc' };
  it.each([
    ['a\rb\r', 'a\nB\n', 'a\rB\r'],
    ['a\r\nb\nc\rd', 'a\nB\nc\nd', 'a\r\nB\nc\rd'],
    ['a\r\nb\nc\rd', 'a\nextra\nb\nc\nd', 'a\r\nextra\r\nb\nc\rd'],
    ['a\r\nb\nc\rd', 'a\nc\nd', 'a\r\nc\rd'],
    ['a\r\nb\nc\rd', 'a\nb\nc\nD\n', 'a\r\nb\nc\rD\r'],
  ])(
    'preserves existing line endings in %j after editing',
    (original, next, expected) => {
      expect(
        fileAction('edit', 'a', 'a', next, {
          ...snapshot,
          content: btoa(original),
        }),
      ).toMatchObject({
        content: expected,
      });
    },
  );
  it('loads an uncached snapshot and commits edits with last_commit_id and CRLF', async () => {
    const fetch = fetchMock()
      .mockResolvedValueOnce(Response.json(snapshot))
      .mockResolvedValueOnce(Response.json({ id: 'new' }));
    const path = 'folder/a #?.txt';
    const data = await repo.snapshot(path, 'main');
    expect(fetch.mock.calls[0]).toEqual([
      expect.stringContaining('/files/folder%2Fa%20%23%3F.txt?ref=main'),
      expect.objectContaining({ cache: 'no-store' }),
    ]);
    await repo.commit(
      'new-branch',
      'Edit',
      [fileAction('edit', path, path, 'new\n', data)],
      'main',
    );
    expect(JSON.parse(String(fetch.mock.calls[1][1]?.body))).toEqual({
      branch: 'new-branch',
      start_branch: 'main',
      commit_message: 'Edit',
      actions: [
        {
          action: 'update',
          file_path: path,
          content: 'new\r\n',
          last_commit_id: 'abc',
        },
      ],
    });
  });
  it('moves without rewriting bytes, deletes only the loaded revision and toggles mode', () => {
    expect(fileAction('move', 'a', 'b', '', snapshot)).toEqual({
      action: 'move',
      previous_path: 'a',
      file_path: 'b',
      last_commit_id: 'abc',
    });
    expect(fileAction('delete', 'a', 'a', '', snapshot)).toEqual({
      action: 'delete',
      file_path: 'a',
      last_commit_id: 'abc',
    });
    expect(
      fileAction('chmod', 'a', 'a', '', {
        ...snapshot,
        execute_filemode: true,
      }),
    ).toEqual({
      action: 'chmod',
      file_path: 'a',
      last_commit_id: 'abc',
      execute_filemode: false,
    });
    expect(() => fileAction('delete', 'a', 'a', '')).toThrow();
  });
  it('handles Unicode text, rejects lossy edits and preserves uploaded binary bytes', async () => {
    expect(decodeContent(await encodeUpload(new Blob(['ветка 🌿'])))).toBe(
      'ветка 🌿',
    );
    const binary = await encodeUpload(new Blob([new Uint8Array([0, 255, 17])]));
    expect(decodeContent(binary)).toBeNull();
    expect(() =>
      fileAction('edit', 'a', 'a', '', { ...snapshot, content: binary }),
    ).toThrow();
    expect(fileAction('replace', 'a', 'a', binary, snapshot)).toMatchObject({
      encoding: 'base64',
      content: 'AP8R',
      last_commit_id: 'abc',
    });
  });
  it('uses a placeholder for directories and excludes traversal', () => {
    expect(fileAction('directory', '', 'a/b', '')).toEqual({
      action: 'create',
      file_path: 'a/b/.gitkeep',
      content: '',
    });
    for (const path of ['/etc', 'a/../b', 'a//b', '.git/config'])
      expect(() => fileAction('create', '', path, '')).toThrow();
  });
});
