import { afterEach, expect, it, vi } from 'vitest';
import { gitlabFilesSource } from './gitlab';

const source = gitlabFilesSource(
  { id: 'work', gitlabUrl: 'https://gitlab.example', gitToken: 'fixture' },
  77,
);
const path = 'packages/mf/README.md';

afterEach(() => vi.unstubAllGlobals());

it.each(['doc.txt', 'logo.png'])(
  'captures the displayed GitLab revision in the same response for %s',
  async (filename) => {
    const commitId = '1'.repeat(40);
    const fetch = vi.fn(
      async () =>
        new Response('data', {
          headers: {
            'X-Gitlab-Commit-Id': commitId,
            'X-Gitlab-Last-Commit-Id': '2'.repeat(40),
          },
        }),
    );
    vi.stubGlobal('fetch', fetch);
    const file = await source.loadFile(
      'main',
      filename,
      new AbortController().signal,
    );
    expect(file).toMatchObject({ content: 'data', commitId });
    expect(fetch).toHaveBeenCalledOnce();
  },
);

it.each(['main', 'HEAD', 'refs/tags/latest', 'abcdef12'])(
  'shares concurrent reads of %s but fetches its latest contents on reopen',
  async (ref) => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response('before'))
      .mockResolvedValueOnce(new Response('after'));
    vi.stubGlobal('fetch', fetch);
    const signal = new AbortController().signal;
    const load = () => source.loadFile(ref, path, signal);

    expect(await Promise.all([load(), load()])).toEqual([
      { content: 'before' },
      { content: 'before' },
    ]);
    expect(fetch).toHaveBeenCalledOnce();
    expect(await load()).toEqual({ content: 'after' });
    expect(fetch).toHaveBeenCalledTimes(2);
    for (const [, options] of fetch.mock.calls)
      expect(options?.cache).toBe('no-store');
  },
);

it.each([40, 64])(
  'reuses content pinned to a %i-character SHA',
  async (length) => {
    const fetch = vi.fn(async () => new Response('pinned'));
    vi.stubGlobal('fetch', fetch);
    const load = () =>
      source.loadFile('a'.repeat(length), path, new AbortController().signal);

    expect(await load()).toEqual({ content: 'pinned' });
    expect(await load()).toEqual({ content: 'pinned' });
    expect(fetch).toHaveBeenCalledOnce();
  },
);

it('bypasses the HTTP cache for images on a branch', async () => {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValue(new Response('image'));
  vi.stubGlobal('fetch', fetch);

  await source.loadFile(
    'feature/docs',
    'logo.png',
    new AbortController().signal,
  );
  expect(fetch.mock.calls[0][1]?.cache).toBe('no-store');
});
