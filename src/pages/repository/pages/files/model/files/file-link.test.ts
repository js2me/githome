import { describe, expect, it } from 'vitest';
import { parseBlobLocation } from '@/shared/lib/gitlab/links/blob';
import { fileProviderUrl } from './file-link';

describe('file links', () => {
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
