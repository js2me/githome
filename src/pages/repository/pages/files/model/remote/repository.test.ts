import { afterEach, describe, expect, it, vi } from 'vitest';
import { gitlabFilesSource } from '@/shared/lib/repository-files/gitlab';
import { decodeContent, encodeUpload, fileAction } from './edit';
import { RemoteRepository } from './repository';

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
    const fetch = fetchMock()
      .mockResolvedValueOnce(Response.json({ name: 'feature/x' }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const branch = await repo.createBranch('feature/x', 'abc123');
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({
      branch: 'feature/x',
      ref: 'abc123',
    });
    await repo.deleteBranch(branch, 'main');
    expect(fetch.mock.calls[1]).toEqual([
      expect.stringContaining('/branches/feature%2Fx'),
      expect.objectContaining({ method: 'DELETE' }),
    ]);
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
  const snapshot = { content: btoa('a\r\nb\r\n'), last_commit_id: 'abc' };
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
    ).toEqual({ action: 'chmod', file_path: 'a', execute_filemode: false });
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
