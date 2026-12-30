import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { comparePushes } from './compare-pushes';

const connection = {
  id: 'gitlab',
  gitlabUrl: 'https://gitlab.example',
  gitToken: 'test',
};
const pair = {
  from: 'a'.repeat(40),
  to: 'b'.repeat(40),
  fromId: 1,
  toId: 2,
  sourceProjectId: 42,
};
const result = {
  commit: { id: pair.to },
  diffs: [{ old_path: 'example.ts', new_path: 'example.ts', diff: '+x' }],
};
describe('compare MR pushes', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const request = (selection = pair, signal = new AbortController().signal) =>
    comparePushes(connection, 77, selection, signal);
  const url = (index: number) =>
    new URL(String(fetchMock.mock.calls[index][0]), connection.gitlabUrl);

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([403, 404])(
    'tries the fork before the target when the source returns %i',
    async (status) => {
      fetchMock
        .mockResolvedValueOnce(new Response(null, { status }))
        .mockResolvedValueOnce(Response.json(result));
      await expect(request()).resolves.toEqual(result.diffs);
      expect(url(0).pathname).toMatch(/projects\/42\/repository\/compare$/);
      expect(url(1).pathname).toMatch(/projects\/77\/repository\/compare$/);
      for (const index of [0, 1]) {
        expect(Object.fromEntries(url(index).searchParams)).toMatchObject({
          from: pair.from,
          to: pair.to,
          straight: 'true',
        });
        expect(fetchMock.mock.calls[index][1]?.cache).toBe('no-store');
      }
    },
  );
  it('returns no changes for equal tips and propagates cancellation before reading', async () => {
    await expect(request({ ...pair, to: pair.from })).resolves.toEqual([]);
    await expect(request(pair, AbortSignal.abort())).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it.each([
    { compare_timeout: true },
    { compare_same_ref: true },
    { diffs: null },
    { diffs: [{}] },
    { diffs: [{ old_path: 'example.ts', new_path: 'example.ts' }] },
    { commit: null },
    { commit: { id: pair.from } },
  ])(
    'fails closed for incomplete or mismatched responses (%j)',
    async (extra) => {
      fetchMock.mockResolvedValueOnce(Response.json({ ...result, ...extra }));
      await expect(request()).rejects.toThrow();
      expect(fetchMock).toHaveBeenCalledOnce();
    },
  );
  it.each([401, 429, 502])(
    'does not mask a source error %i with a second project',
    async (status) => {
      fetchMock.mockResolvedValueOnce(new Response(null, { status }));
      await expect(request()).rejects.toMatchObject({ status });
      expect(fetchMock).toHaveBeenCalledOnce();
    },
  );
});
