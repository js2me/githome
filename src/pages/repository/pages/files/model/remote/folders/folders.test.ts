import { afterEach, describe, expect, it, vi } from 'vitest';
import { RemoteRepository } from '../repository';
import { archiveFormats, archiveRequest, downloadArchive } from './archive';
import { directoryPermalink } from './permalink';

const connection = {
  id: 'test',
  gitlabUrl: 'https://gitlab.example/nested',
  gitToken: 'fixture',
};
const api = new RemoteRepository(connection, 42, new AbortController().signal);
const project = 'team/app';
const folder = {
  id: 'b'.repeat(40),
  path: 'src #/模块',
  name: '模块',
  type: 'tree',
} as const;
const ref = 'topic/sample';
const sha = 'a'.repeat(40);
const source = { project, ref, branch: true, path: folder.path };
const form = (format = 'zip', exclude = '') => {
  const data = new FormData();
  data.set('format', format);
  data.set('exclude', exclude);
  return data;
};
const fetchMock = () => {
  const fn = vi.fn<typeof globalThis.fetch>();
  vi.stubGlobal('fetch', fn);
  return fn;
};
afterEach(() => vi.unstubAllGlobals());

describe('Repository archives', () => {
  it.each(archiveFormats)(
    'requests %s for a branch, keeps unambiguous paths and excludes duplicate entries',
    (format) => {
      const data = form(
        format,
        'src #/模块/dist\n\nsrc #/模块/dist\r\nLICENSE',
      );
      data.set('lfs', 'on');
      const archive = archiveRequest(api.path, source, data);
      const url = new URL(archive.url, connection.gitlabUrl);
      expect(url.pathname).toBe(`/projects/42/repository/archive.${format}`);
      expect(Object.fromEntries(url.searchParams)).toEqual({
        sha: ref,
        ref_type: 'heads',
        path: folder.path,
        include_lfs_blobs: 'true',
        exclude_paths: `${folder.path}/dist,LICENSE`,
      });
      expect(archive.name).toBe(`模块-topic-sample.${format}`);
    },
  );
  it('pins the entire repository at a commit without branch hints or LFS blobs', async () => {
    const fetch = fetchMock().mockResolvedValue(
      new Response('zip', { headers: { 'content-type': 'application/zip' } }),
    );
    const result = await downloadArchive(
      api,
      { project, ref: sha, branch: false },
      form(),
    );
    expect(result.name).toBe('app-aaaaaaaa.zip');
    expect(await result.blob.text()).toBe('zip');
    expect(String(fetch.mock.calls[0][0])).toContain(
      `archive.zip?sha=${sha}&include_lfs_blobs=false`,
    );
    expect(fetch.mock.calls[0][1]).toMatchObject({
      signal: api.signal,
      cache: 'no-store',
      redirect: 'error',
    });
  });
  it.each([
    'a,b',
    '../escape',
    '/dir',
    'a//b',
    'a/./b',
    'a/.Git',
    'target\0x',
    '  a',
    'a ',
  ])('rejects an ambiguous exclusion %s', (path) => {
    expect(() => archiveRequest(api.path, source, form('zip', path))).toThrow();
  });
  it('rejects an unknown format, invalid commit, and unsafe subpath', () => {
    expect(() =>
      archiveRequest(api.path, source, form('zip?other=1')),
    ).toThrow();
    expect(() =>
      archiveRequest(api.path, { ...source, branch: false }, form()),
    ).toThrow();
    expect(() =>
      archiveRequest(api.path, { ...source, path: '../' }, form()),
    ).toThrow();
  });
  it('does not save login pages, empty bodies, or errors as archives', async () => {
    fetchMock()
      .mockResolvedValueOnce(
        new Response('error', { headers: { 'content-type': 'text/html' } }),
      )
      .mockResolvedValueOnce(new Response(''))
      .mockResolvedValueOnce(Response.json({ error: 'Not an archive' }));
    for (let i = 0; i < 3; i++)
      await expect(downloadArchive(api, source, form())).rejects.toThrow();
  });
});
describe('Permanent folder links', () => {
  it('resolves the branch and matches the exact tree on a later page at that SHA', async () => {
    const fetch = fetchMock()
      .mockResolvedValueOnce(Response.json({ name: ref, commit: { id: sha } }))
      .mockResolvedValueOnce(
        Response.json([{ path: 'other' }], { headers: { 'X-Next-Page': '2' } }),
      )
      .mockResolvedValueOnce(Response.json([folder]));
    await expect(
      directoryPermalink(api, project, folder, ref, true),
    ).resolves.toBe(
      connection.gitlabUrl +
        '/team/app/-/tree/' +
        sha +
        '/src%20%23/%E6%A8%A1%E5%9D%97',
    );
    expect(String(fetch.mock.calls[0][0])).toContain(
      '/branches/topic%2Fsample',
    );
    expect(String(fetch.mock.calls[2][0])).toContain(
      `tree?ref=${sha}&path=src+%23&per_page=100&page=2`,
    );
    for (const [, options] of fetch.mock.calls)
      expect(options?.cache).toBe('no-store');
  });
  it('does not follow a moved branch, changed folder, or file replacement', async () => {
    fetchMock()
      .mockResolvedValueOnce(
        Response.json({ name: 'main', commit: { id: sha } }),
      )
      .mockResolvedValueOnce(Response.json([{ ...folder, id: 'different' }]))
      .mockResolvedValueOnce(Response.json([{ ...folder, type: 'blob' }]));
    await expect(
      directoryPermalink(api, project, folder, ref, true),
    ).rejects.toThrow();
    await expect(
      directoryPermalink(api, project, folder, sha, false),
    ).rejects.toThrow();
    await expect(
      directoryPermalink(api, project, folder, sha, false),
    ).rejects.toThrow();
  });
});
