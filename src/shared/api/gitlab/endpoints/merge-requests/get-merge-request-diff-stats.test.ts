import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GitLabProjectDC } from '../../data-contracts';
import { getMergeRequestDiffStats } from './get-merge-request-diff-stats';

const connection = {
  id: 'gitlab',
  gitlabUrl: 'https://gitlab.example',
  gitToken: 'fake+token',
};
const project = {
  id: 42,
  path_with_namespace: 'group/project',
} as GitLabProjectDC;
const metadata = {
  size: 608,
  real_size: '608',
  added_lines: 6322,
  removed_lines: 7065,
  render_overflow_warning: false,
};

describe('getMergeRequestDiffStats', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const request = (
    version: number | null = null,
    signal = new AbortController().signal,
  ) => getMergeRequestDiffStats(connection, project, 2853, version, signal);
  const requestUrl = () =>
    new URL(String(fetchMock.mock.calls[0][0]), connection.gitlabUrl);

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('reads the total counts independently of the diff files', async () => {
    fetchMock.mockResolvedValue(Response.json(metadata));

    await expect(request()).resolves.toEqual({
      files: 608,
      filesCapped: false,
      additions: 6322,
      deletions: 7065,
      partial: false,
    });
    const url = requestUrl();
    expect(url.pathname).toMatch(
      /group\/project\/-\/merge_requests\/2853\/diffs_metadata\.json$/,
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      diff_head: 'true',
      view: 'inline',
      w: '0',
    });
    expect(
      new Headers(fetchMock.mock.calls[0][1]?.headers).get('PRIVATE-TOKEN'),
    ).toBe(connection.gitToken);
    expect(fetchMock.mock.calls[0][1]?.cache).toBe('no-store');
  });

  it('requests metadata for the selected version and preserves a capped count', async () => {
    fetchMock.mockResolvedValue(
      Response.json({ ...metadata, size: 550, real_size: '1000+' }),
    );

    await expect(request(7)).resolves.toMatchObject({
      files: 1000,
      filesCapped: true,
      partial: true,
    });
    expect(requestUrl().searchParams.get('diff_id')).toBe('7');
    expect(requestUrl().searchParams.has('diff_head')).toBe(false);
  });

  it('honors the overflow warning even with an exact file count', async () => {
    fetchMock.mockResolvedValue(
      Response.json({ ...metadata, render_overflow_warning: true }),
    );
    await expect(request()).resolves.toMatchObject({
      files: 608,
      filesCapped: false,
      partial: true,
    });
  });

  it('accepts zero counts and uses size when real_size is absent', async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        size: 0,
        added_lines: 0,
        removed_lines: 0,
      }),
    );
    await expect(request()).resolves.toEqual({
      files: 0,
      filesCapped: false,
      additions: 0,
      deletions: 0,
      partial: false,
    });
  });

  it('falls back when the web endpoint or its line totals are unavailable', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(Response.json({ size: 608 }))
      .mockResolvedValueOnce(new Response('<html>Sign in</html>'));

    await expect(request()).resolves.toBeNull();
    await expect(request()).resolves.toBeNull();
    await expect(request()).resolves.toBeNull();
  });

  it('keeps a proxy outage distinct from missing metadata', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 502 }));
    await expect(request()).rejects.toMatchObject({ status: 502 });
  });

  it('does not treat a cancelled request as missing metadata', async () => {
    const controller = new AbortController();
    controller.abort();
    fetchMock.mockRejectedValue(controller.signal.reason);
    await expect(request(null, controller.signal)).rejects.toBe(
      controller.signal.reason,
    );
  });
});
