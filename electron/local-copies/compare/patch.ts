import { isUtf8 } from 'node:buffer';
import type { LocalFileResult } from '../../../src/shared/lib/local-copies/types';
import { maxFileBytes } from '../files';
import { fields, git, gitBytes, LocalCopyError, line } from '../git';
import type { FilePair } from './files';
import type { ComparisonRange, Reader } from './range';

const maxLines = 50_000;
const gitlink = '160000';
const absent = '000000';

async function binaryAttribute({ root, overrides }: Reader, revision: string, path: string) {
  try {
    // Consult the committed attributes only. A local change to .gitattributes
    // must not change what is previewed for an incoming revision.
    const [, , driver] = fields(
      await git(root, ['check-attr', `--source=${revision}`, '-z', 'diff', '--', path], { overrides }),
    );
    if (driver === 'unset') return true;
    if (!driver || driver === 'unspecified' || driver === 'set') return false;
    return (
      line(
        await git(root, ['config', '--bool', '--get', `diff.${driver}.binary`], {
          overrides,
          allowMissing: true,
        }),
      ) === 'true'
    );
  } catch (error) {
    // Older Git versions have no check-attr --source. Fall back to the byte
    // check, never to the working tree or a driver configured by the repo.
    if (error instanceof LocalCopyError && error.code === 'gitFailed') return false;
    throw error;
  }
}

async function content({ root, overrides }: Reader, mode: string, oid: string) {
  if (mode === absent) return Buffer.alloc(0);
  // Gitlinks identify commits in another repository. Never descend into, or
  // try to fetch, the submodule to display the two pointers.
  if (mode === gitlink) return Buffer.from(`Subproject commit ${oid}\n`);
  return gitBytes(root, ['cat-file', 'blob', oid], { overrides, maxBuffer: maxFileBytes });
}

function fullSide(bytes: Buffer, prefix: string) {
  if (!bytes.length) return { range: '0,0', lines: '' };
  const lines = bytes.toString('utf8').split('\n', maxLines + 2);
  if (lines.length > maxLines + 1) throw new LocalCopyError('tooLarge');
  const terminated = lines.at(-1) === '';
  if (terminated) lines.pop();
  const range = lines.length === 1 ? '1' : `1,${lines.length}`;
  const text = `${prefix + lines.join(`\n${prefix}`)}\n`;
  return { range, lines: terminated ? text : `${text}\\ No newline at end of file\n` };
}

function fullPatch(before: Buffer, after: Buffer) {
  if (!before.length && !after.length) return '';
  const old = fullSide(before, '-');
  const next = fullSide(after, '+');
  return `@@ -${old.range} +${next.range} @@\n${old.lines}${next.lines}`;
}

export async function readComparedPatch(
  reader: Reader,
  range: ComparisonRange,
  pair: FilePair,
): Promise<LocalFileResult> {
  const { file, before, after } = pair;
  if (before === after) return { kind: 'text', text: '' };
  const { root, overrides } = reader;
  try {
    const [left, right, oldBinary, newBinary] = await Promise.all([
      content(reader, file.a_mode, before),
      content(reader, file.b_mode, after),
      range.base &&
        file.a_mode.startsWith('100') &&
        binaryAttribute(reader, range.base, file.oldPath ?? file.path),
      file.b_mode.startsWith('100') && binaryAttribute(reader, range.head, file.path),
    ]);
    if (oldBinary || newBinary || [left, right].some((blob) => blob.includes(0) || !isUtf8(blob)))
      return { kind: 'binary' };
    let text: string;
    if (!left.length || !right.length || file.a_mode === gitlink || file.b_mode === gitlink) {
      text = fullPatch(left, right);
    } else {
      // Pathspecs can match entire directories and alter rename detection.
      // Diff the exact pair of blobs the full tree comparison selected.
      const patch = await gitBytes(
        root,
        [
          'diff',
          '--no-ext-diff',
          '--no-textconv',
          '--no-color',
          '--no-relative',
          '--no-renames',
          '--text',
          '--unified=3',
          before,
          after,
          '--',
        ],
        { overrides, maxBuffer: maxFileBytes },
      );
      const start = patch.indexOf('\n@@ ');
      if (start < 0) return { kind: 'unavailable' };
      text = patch.subarray(start + 1).toString('utf8');
    }
    if (Buffer.byteLength(text) > maxFileBytes || text.split('\n', maxLines + 1).length > maxLines)
      return { kind: 'tooLarge' };
    return { kind: 'text', text };
  } catch (error) {
    if (error instanceof LocalCopyError) {
      if (error.code === 'tooLarge') return { kind: 'tooLarge' };
      if (error.code === 'gitFailed') return { kind: 'unavailable' };
    }
    throw error;
  }
}
