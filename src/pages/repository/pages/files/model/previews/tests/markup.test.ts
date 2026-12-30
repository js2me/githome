import { afterEach, describe, expect, it, vi } from 'vitest';
import { readMarkup } from '../formats/markup';

const sha = 'a'.repeat(40);
const path = 'docs/sample #1.rst';
const source = {
  connection: {
    id: 'test',
    gitlabUrl: 'https://gitlab.example',
    gitToken: 'mock',
  },
  projectId: 7,
  projectPath: 'team/repository',
  ref: 'main',
  commitId: sha,
};
const html = '<div>Example</div>';
const blob = {
  id: 'b'.repeat(40),
  path,
  html,
  rich_viewer: 'markup',
  permalink: `/team/repository/-/blob/${sha}/docs/sample%20%231.rst`,
};
const signal = new AbortController().signal;
const mock = () => {
  const fetch = vi.fn<typeof globalThis.fetch>();
  vi.stubGlobal('fetch', fetch);
  return fetch;
};
afterEach(() => vi.unstubAllGlobals());

describe('GitLab rendered markup', () => {
  it('uses the exact displayed file commit, encodes each path segment, and rejects redirects', async () => {
    const fetch = mock().mockResolvedValueOnce(Response.json(blob));
    expect(await readMarkup(source, path, 'Example', signal)).toBe(html);
    expect(fetch).toHaveBeenCalledOnce();
    const [url, options] = fetch.mock.calls[0];
    expect(url).toContain(
      `/team/repository/-/blob/${sha}/docs/sample%20%231.rst?format=json&viewer=rich&expanded=true`,
    );
    expect(options).toMatchObject({ cache: 'no-store', redirect: 'manual' });
  });
  it('checks content before pinning a mutable branch if commit headers are unavailable', async () => {
    const fetch = mock().mockResolvedValueOnce(
      Response.json({ commit_id: sha, content: btoa('different') }),
    );
    await expect(
      readMarkup({ ...source, commitId: undefined }, path, 'Example', signal),
    ).rejects.toThrow();
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0][0]).toContain(
      '/api/v4/projects/7/repository/files/docs%2Fsample%20%231.rst?ref=main',
    );
  });
  it.each([
    { path: 'different' },
    { permalink: '/team/repository/-/blob/main/path' },
    { id: 'bad' },
    { rich_viewer: 'download' },
    { render_error: 'too_large' },
    { html: null },
  ])('does not use inconsistent markup %o', async (change) => {
    mock().mockResolvedValueOnce(Response.json({ ...blob, ...change }));
    await expect(readMarkup(source, path, 'Example', signal)).rejects.toThrow();
  });
  it('rejects unsafe paths and aborted or oversize documents before any web request', async () => {
    const fetch = mock();
    await expect(
      readMarkup(source, '../bad', 'Example', signal),
    ).rejects.toThrow();
    await expect(
      readMarkup(
        { ...source, projectPath: '//other.invalid/repo' },
        path,
        'Example',
        signal,
      ),
    ).rejects.toThrow();
    await expect(
      readMarkup(source, path, 'Example', AbortSignal.abort()),
    ).rejects.toThrow();
    await expect(
      readMarkup(source, path, 'a'.repeat(2 * 1024 * 1024 + 1), signal),
    ).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });
});
