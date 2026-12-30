import { expect, it, vi } from 'vitest';
import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import type { GitDiffProps, GitDiffVM } from '../../vm';
import { FileGitDiff } from '..';

const patch = '@@ -1 +1 @@\n-old\n+new\n';
function file(
  payload: Partial<GitDiffProps>,
  change: Partial<ReviewFileChange> = {},
) {
  return new FileGitDiff(
    { payload, scheduleCollapsedExpand: vi.fn() } as unknown as GitDiffVM,
    {
      old_path: 'old.txt',
      new_path: 'new.txt',
      diff: patch,
      deleted_file: false,
      new_file: false,
      renamed_file: false,
      ...change,
    },
  );
}

it.each([
  [{ renamed_file: true }, 'new.txt', 'head'],
  [{ deleted_file: true }, 'old.txt', 'base'],
  [{ new_file: true }, 'new.txt', 'head'],
] as const)('copies the complete version of %o', async (change, path, ref) => {
  const loadFileContent = vi.fn(async () => 'whole file\n');
  const { content } = file(
    { loadFileContent, headRef: 'head', baseRef: 'base' },
    change,
  );
  expect(content.copyLabel).toBe('diff.copyContents');
  expect(await content.copyFileContent()).toBe('whole file\n');
  expect(loadFileContent).toHaveBeenCalledExactlyOnceWith(path, ref, true);
});

it('labels the patch accurately without a loader, even if the file is collapsed', async () => {
  const { content } = file({ headRef: 'head' }, { generated_file: true });
  expect(content.effectiveDiff).toBe('');
  expect(content.copyLabel).toBe('diff.copyPatch');
  expect(await content.copyFileContent()).toBe(patch);
});

it('does not load deleted files from the head if a base is missing', async () => {
  const loadFileContent = vi.fn();
  const { content } = file(
    { loadFileContent, headRef: 'head' },
    { deleted_file: true },
  );
  expect(content.copyLabel).toBe('diff.copyPatch');
  expect(await content.copyFileContent()).toBe(patch);
  expect(loadFileContent).not.toHaveBeenCalled();
});

it('hides the button for an empty patch without a ref and never copies an empty string', async () => {
  const { content } = file({ loadFileContent: vi.fn() }, { diff: ' \n' });
  expect(content.copyLabel).toBeUndefined();
  await expect(content.copyFileContent()).rejects.toThrow();
  content.dispose();
});

it('does not silently copy a patch when a requested full file cannot load', async () => {
  const { content } = file({
    loadFileContent: vi.fn().mockRejectedValue(new Error('offline')),
    headRef: 'head',
  });
  expect(content.copyLabel).toBe('diff.copyContents');
  await expect(content.copyFileContent()).rejects.toThrow('offline');
});

it('avoids a permanent loading indicator for an empty modified file without a merge base', () => {
  const { content, meta } = file(
    { loadFileContent: vi.fn(), headRef: 'head' },
    { diff: '' },
  );
  expect(content.copyLabel).toBe('diff.copyContents');
  expect(meta.isLazyCollapsed).toBe(false);
  content.dispose();
});
