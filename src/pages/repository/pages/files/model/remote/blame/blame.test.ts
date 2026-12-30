import { afterEach, describe, expect, it, vi } from 'vitest';
import { RemoteRepository } from '../repository';
import { blameAge, pageRange } from './page';
import { attributions } from './query';
import { blameSource } from './source';

const api = new RemoteRepository(
  { id: 'test', gitlabUrl: 'https://gitlab.example', gitToken: 'test' },
  78,
  new AbortController().signal,
);
const target = { path: 'src/new file.ts', sha: 'a'.repeat(40) };
const group = {
  commit: {
    sha: 'b'.repeat(40),
    title: 'Initial revision',
    parentSha: 'c'.repeat(40),
    committedDate: '2025-01-01T00:00:00Z',
  },
  lineno: 2,
  span: 2,
  previousPath: 'old/file.ts',
};
const options = { start: 2, end: 3, project: 'team/session', ignore: false };
const source = blameSource(target, 'one\r\n\r\n<span>line</span>\r\n', options);
const graphql = (groups: unknown, path = target.path) =>
  Response.json({
    data: {
      project: {
        repository: {
          blobs: { nodes: [{ path, blame: { groups } }] },
          ignored: { nodes: [{ path: '.git-blame-ignore-revs' }] },
        },
      },
    },
  });
const mock = () => {
  const fn = vi.fn<typeof globalThis.fetch>();
  vi.stubGlobal('fetch', fn);
  return fn;
};
afterEach(() => vi.unstubAllGlobals());

describe('Line authors', () => {
  it('uses Git line numbering for empty files, blank lines, CRLF and the last newline', () => {
    expect(blameSource(target, '').lines).toEqual([]);
    expect(blameSource(target, '\n').lines).toEqual(['']);
    expect(blameSource(target, 'a\n\n').lines).toEqual(['a', '']);
    expect(blameSource(target, 'line').lines).toEqual(['line']);
    expect(source.selection).toEqual({ start: 2, end: 3 });
    expect(source.lines).toEqual(['one', '', '<span>line</span>']);
    expect(
      blameSource(target, 'a\nb\n', { start: 2, end: 3 }).selection,
    ).toEqual({ start: 2, end: 2 });
  });
  it('rejects mutable revisions, binary text, LFS pointers and invalid paths', () => {
    expect(() => blameSource({ ...target, sha: 'main' }, 'x')).toThrow();
    expect(() => blameSource({ ...target, path: '../file.ts' }, 'x')).toThrow();
    expect(() => blameSource(target, 'binary\0')).toThrow();
    expect(() =>
      blameSource(
        target,
        `version https://git-lfs.github.com/spec/v1\noid sha256:${'a'.repeat(64)}\nsize 4\n`,
      ),
    ).toThrow();
  });
  it('pages only the selected range in groups of at most 100 lines', () => {
    const range = { start: 14, end: 218 };
    expect(pageRange(range, 1)).toEqual({ start: 14, end: 113 });
    expect(pageRange(range, 113)).toEqual({ start: 14, end: 113 });
    expect(pageRange(range, 114)).toEqual({ start: 114, end: 213 });
    expect(pageRange(range, 219)).toEqual({ start: 214, end: 218 });
  });
  it('assigns age buckets only to valid dates', () => {
    expect(blameAge()).toBeUndefined();
    expect(blameAge('invalid')).toBeUndefined();
    expect(blameAge(new Date().toISOString())).toBe(4);
    expect(blameAge('2001-01-01')).toBe(0);
  });
  it('requests the ignore file on the default branch and raw source at a fixed revision', async () => {
    const fetch = mock().mockResolvedValue(graphql([group]));
    const result = await attributions(api, source, options);
    const { query, variables } = JSON.parse(
      String(fetch.mock.calls[0][1]?.body),
    );
    expect(query).toContain('ignored:blobs(paths:[".git-blame-ignore-revs"])');
    expect(query).not.toMatch(/\blines\b/);
    expect(variables).toEqual({
      project: options.project,
      ref: target.sha,
      path: target.path,
      from: 2,
      to: 3,
      ignore: false,
      detect: true,
    });
    expect(result.canIgnore).toBe(true);
    expect(result.groups[0]).toMatchObject({
      first: 2,
      lines: ['', '<span>line</span>'],
      previous: { sha: group.commit.parentSha, path: group.previousPath },
    });
  });
  it('does not navigate to unknown or malformed previous paths', async () => {
    const fetch = mock();
    for (const previousPath of [null, undefined, '../other', '/root']) {
      fetch.mockResolvedValueOnce(graphql([{ ...group, previousPath }]));
      expect(
        (await attributions(api, source, options)).groups[0].previous,
      ).toBeUndefined();
    }
  });
  it('rejects missing, overlapping or mismatched attribution data', async () => {
    const fetch = mock();
    for (const groups of [
      null,
      [],
      [group, group],
      [{ ...group, lineno: 1 }],
      [{ ...group, span: 3 }],
      [{ ...group, span: 1 }],
      [{ ...group, commit: { sha: 'main' } }],
    ]) {
      fetch.mockResolvedValueOnce(graphql(groups));
      await expect(attributions(api, source, options)).rejects.toThrow();
    }
    fetch.mockResolvedValueOnce(graphql([group], 'other'));
    await expect(attributions(api, source, options)).rejects.toThrow();
  });
  it('rejects unsafe ranges before reaching the server', async () => {
    const fetch = mock();
    for (const range of [
      { start: 0 },
      { start: 4 },
      { end: 4 },
      { end: 103 },
      { start: 1.5 },
      { ignore: true },
    ])
      await expect(
        attributions(api, source, { ...options, ...range }),
      ).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });
  it('falls back to ranged REST only on unsupported schemas and only without ignored commits', async () => {
    const unsupported = () =>
      Response.json({
        errors: [
          { message: 'Unknown field', extensions: { code: 'undefinedField' } },
        ],
      });
    const fetch = mock()
      .mockResolvedValueOnce(unsupported())
      .mockResolvedValueOnce(
        Response.json([
          {
            commit: { id: group.commit.sha, message: 'Title\n\nbody' },
            lines: ['', '<span>line</span>'],
          },
        ]),
      )
      .mockResolvedValueOnce(unsupported())
      .mockResolvedValueOnce(new Response('Busy', { status: 429 }));
    const result = await attributions(api, source, options);
    expect(result.rest).toBe(true);
    expect(result.groups[0]).toMatchObject({
      title: 'Title',
      first: 2,
      previous: undefined,
    });
    expect(String(fetch.mock.calls[1][0])).toContain(
      `/files/src%2Fnew%20file.ts/blame?ref=${target.sha}&range%5Bstart%5D=2&range%5Bend%5D=3`,
    );
    await expect(
      attributions(api, source, { ...options, canIgnore: true, ignore: true }),
    ).rejects.toThrow();
    await expect(attributions(api, source, options)).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(4);
  });
});
