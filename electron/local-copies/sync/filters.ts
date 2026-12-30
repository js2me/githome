import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fields, git, gitBytes, LocalCopyError } from '../git';

// Check just the paths involved. Installing LFS globally must not block
// unrelated updates. Both rename endpoints matter, including a renamed rules file.
export async function checkCheckoutFilters(
  root: string,
  head: string,
  target: string,
  overrides: string[],
) {
  const input = await gitBytes(
    root,
    [
      'diff-tree', '-r', '--no-commit-id', '--name-only', '-z',
      '--no-renames', '--no-ext-diff', '--no-textconv', head, target, '--',
    ],
    { overrides },
  );
  if (!input.length) return;
  const paths = fields(input.toString('latin1'));

  // Pipe the NUL-delimited paths back to Git byte-for-byte, including filenames
  // with newlines or characters outside UTF-8. Never invoke the filter itself.
  const check = async (options: string[], indexFile?: string) => {
    const result = await git(root, ['check-attr', ...options, '-z', '--stdin', 'filter'], {
      overrides, input, indexFile,
    });
    const records = fields(result);
    if (records.length !== paths.length * 3) throw new LocalCopyError('gitFailed');
    for (let i = 2; i < records.length; i += 3) {
      if (!['unspecified', 'unset', 'set', ''].includes(records[i]))
        throw new LocalCopyError('checkoutFilter');
    }
  };
  await check([]);
  if (!paths.some((file) => /(?:^|\/)\.gitattributes$/i.test(file))) {
    await check(['--cached']);
    return;
  }
  // Inspect incoming .gitattributes even on Git versions predating
  // check-attr --source. read-tree writes only a disposable, isolated index.
  const dir = await mkdtemp(path.join(tmpdir(), 'githome-attributes-'));
  try {
    const indexFile = path.join(dir, 'index');
    await git(root, ['read-tree', target], {
      indexFile,
      overrides: [...overrides, '-c', 'core.splitIndex=false', '-c', 'core.sparseCheckout=false'],
    });
    await check(['--cached'], indexFile);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
