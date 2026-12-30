import { isUtf8 } from 'node:buffer';
import type { LocalCompareFile } from '../../../src/shared/lib/local-copies/compare';
import { safePath } from '../files';
import { fields, gitBytes, LocalCopyError } from '../git';
import { type ComparisonRange, isObjectId, type Reader } from './range';

export interface FilePair {
  file: LocalCompareFile;
  before: string;
  after: string;
}
const maxFiles = 20_000;
const status = { A: 'added', D: 'deleted', M: 'modified', T: 'modified', R: 'renamed' } as const;

export async function listComparedFiles(
  { root, overrides }: Reader,
  { base, head }: ComparisonRange,
): Promise<FilePair[]> {
  const output = await gitBytes(
    root,
    [
      'diff-tree',
      '-r',
      '--no-commit-id',
      '--raw',
      '-z',
      '--no-abbrev',
      '--no-ext-diff',
      '--no-textconv',
      '--no-color',
      '--no-relative',
      '--ignore-submodules=none',
      '--find-renames=50%',
      '-l500',
      ...(base ? [base, head] : ['--root', head]),
      '--',
    ],
    { overrides },
  );
  // Never let two byte-distinct paths collapse to the same replacement string.
  if (!isUtf8(output)) throw new LocalCopyError('gitFailed');
  const records = fields(output.toString('utf8'));
  const pairs: FilePair[] = [];
  for (let i = 0; i < records.length; ) {
    if (pairs.length >= maxFiles) throw new LocalCopyError('tooLarge');
    const header = /^:(\d{6}) (\d{6}) (\w+) (\w+) ([ADMT]|R\d{1,3})$/.exec(records[i++]);
    if (!header) throw new LocalCopyError('gitFailed');
    const [, a_mode, b_mode, before, after, code] = header;
    const kind = status[code[0] as keyof typeof status];
    const first = records[i++];
    const path = kind === 'renamed' ? records[i++] : first;
    if (!isObjectId(before) || !isObjectId(after) || !safePath(path) || !safePath(first))
      throw new LocalCopyError('gitFailed');
    pairs.push({
      file: {
        path,
        ...(kind === 'renamed' && { oldPath: first }),
        status: kind,
        a_mode,
        b_mode,
      },
      before,
      after,
    });
  }
  return pairs;
}
