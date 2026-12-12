import { createPatch } from 'diff';
import type {
  LocalChange,
  LocalChangeGroup,
  LocalFileResult,
} from '../../src/shared/lib/local-copies/types';
import { maxFileBytes, readWorkingFile, safePath, trackedOrUnignored } from './files';
import { fields, filterOverrides, git, LocalCopyError } from './git';

// Two independent diffs preserve files changed both in the index and on disk.
const diffArgs = (group: LocalChangeGroup) => [
  'diff',
  ...(group === 'staged' ? ['--cached'] : []),
  '--no-ext-diff',
  '--no-textconv',
  '--no-color',
  '--find-renames',
  '--ignore-submodules=all',
];

const statusByCode = { A: 'added', D: 'deleted', U: 'conflict' } as const;

export async function listChanges(root: string): Promise<LocalChange[]> {
  const overrides = await filterOverrides(root);
  const [staged, unstaged, untracked, conflicts] = await Promise.all([
    git(root, [...diffArgs('staged'), '--name-status', '-z', '--'], { overrides }),
    git(root, [...diffArgs('unstaged'), '--name-status', '-z', '--'], { overrides }),
    git(root, ['ls-files', '-z', '--others', '--exclude-standard']),
    git(root, ['ls-files', '-z', '--unmerged']),
  ]);
  const conflicted = new Set(
    fields(conflicts).map((record) => record.slice(record.indexOf('\t') + 1)),
  );
  const tracked = (group: LocalChangeGroup, output: string) => {
    const records = fields(output);
    const changes: LocalChange[] = [];
    for (let index = 0; index < records.length; ) {
      const code = records[index++];
      const renamed = code.startsWith('R');
      const first = records[index++];
      const path = renamed ? records[index++] : first;
      if (safePath(path) && !conflicted.has(path) && (!renamed || safePath(first)))
        changes.push({
          group,
          path,
          ...(renamed && { oldPath: first }),
          status: renamed
            ? 'renamed'
            : (statusByCode[code as keyof typeof statusByCode] ?? 'modified'),
        });
    }
    return changes;
  };
  return [
    ...tracked('staged', staged),
    ...tracked('unstaged', unstaged),
    ...fields(untracked)
      .filter(safePath)
      .map((path): LocalChange => ({ group: 'unstaged', path, status: 'untracked' })),
    ...[...conflicted]
      .filter(safePath)
      .map((path): LocalChange => ({ group: 'unstaged', path, status: 'conflict' })),
  ];
}

const patchHunks = (patch: string) => {
  const first = patch.indexOf('\n@@');
  return first >= 0 ? patch.slice(first + 1) : '';
};

export async function readDiff(root: string, change: LocalChange): Promise<LocalFileResult> {
  if (!safePath(change.path) || !['staged', 'unstaged'].includes(change.group))
    return { kind: 'unavailable' };
  if (change.oldPath !== undefined && !safePath(change.oldPath)) return { kind: 'unavailable' };
  if (change.status === 'conflict') return { kind: 'unavailable' };
  if (change.status === 'untracked') {
    if (!(await trackedOrUnignored(root, change.path, true))) return { kind: 'unavailable' };
    const file = await readWorkingFile(root, change.path);
    if (file.kind !== 'text') return file;
    const patch = createPatch('file', '', file.text);
    return { kind: 'text', text: patchHunks(patch) };
  }
  try {
    const overrides = await filterOverrides(root);
    const patch = await git(
      root,
      [
        ...diffArgs(change.group),
        '--no-relative',
        '--no-color',
        '--src-prefix=a/',
        '--dst-prefix=b/',
        '--unified=3',
        '--',
        ...(change.oldPath ? [change.oldPath] : []),
        change.path,
      ],
      { overrides, maxBuffer: maxFileBytes },
    );
    const text = patchHunks(patch);
    if (text) return { kind: 'text', text };
    if (/^Binary files .* differ$/m.test(patch) || /^GIT binary patch$/m.test(patch))
      return { kind: 'binary' };
    return { kind: 'text', text: '' };
  } catch (error) {
    if (error instanceof LocalCopyError && error.code === 'tooLarge') return { kind: 'tooLarge' };
    throw error;
  }
}
