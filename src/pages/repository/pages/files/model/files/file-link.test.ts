import { describe, expect, it } from 'vitest';
import { parseBlobLocation } from '@/shared/lib/gitlab/links/blob';
import { fileProviderUrl, selectFileLines } from './file-link';

describe('file links', () => {
  it('preserves the original anchor while crossing it with Shift', () => {
    const anchor = selectFileLines(6, false);
    const reverse = selectFileLines(2, true, anchor);
    expect(reverse).toEqual({ anchor: 6, start: 2, end: 6 });
    expect(selectFileLines(9, true, reverse)).toEqual({
      anchor: 6,
      start: 6,
      end: 9,
    });
    expect(selectFileLines(8, false, reverse)).toEqual({
      anchor: 8,
      start: 8,
      end: 8,
    });
  });
  it('formats GitLab and GitHub ranges and round trips GitLab ranges', () => {
    const sha = 'a'.repeat(40);
    const repo = 'https://gitlab.test/team/demo';
    const url = fileProviderUrl(repo, 'gitlab', sha, 'file.ts', 6, 9);
    expect(url).toBe(`${repo}/-/blob/${sha}/file.ts#L6-9`);
    expect(parseBlobLocation(url ?? '')?.lines).toEqual({ start: 6, end: 9 });
    expect(fileProviderUrl(repo, 'gitlab', sha, 'file.ts', 6, 6)).toBe(
      `${repo}/-/blob/${sha}/file.ts#L6`,
    );
    expect(
      fileProviderUrl(
        'https://github.com/team/demo',
        'github',
        sha,
        'file.ts',
        6,
        9,
      ),
    ).toBe(`https://github.com/team/demo/blob/${sha}/file.ts#L6-L9`);
  });
  it('preserves GitLab repository subpaths, branch slashes and encoded file names', () => {
    const url = fileProviderUrl(
      'https://gitlab.test/root/group/repo',
      'gitlab',
      'feature/my-branch',
      'src/hello #world.ts',
      42,
    );
    expect(url).toBe(
      'https://gitlab.test/root/group/repo/-/blob/feature%2Fmy-branch/src/hello%20%23world.ts#L42',
    );
    expect(parseBlobLocation(url ?? '')).toMatchObject({
      parts: ['feature/my-branch', 'src', 'hello #world.ts'],
      lines: { start: 42, end: 42 },
    });
  });

  it('builds a GitHub file URL without a line fragment when no line is selected', () => {
    expect(
      fileProviderUrl(
        'https://github.com/team/repo',
        'github',
        'main',
        'src/file.ts',
      ),
    ).toBe('https://github.com/team/repo/blob/main/src/file.ts');
  });
});
