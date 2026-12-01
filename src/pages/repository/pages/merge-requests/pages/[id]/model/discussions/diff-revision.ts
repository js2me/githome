import type {
  GitLabMergeRequestChangeDC,
  GitLabMergeRequestDC,
  GitLabMergeRequestVersionDC,
  GitLabNotePositionDC,
} from '@/shared/api/gitlab';

const refs = ['base', 'start', 'head'] as const;

export const getDiscussionDiffRevision = (
  position: GitLabNotePositionDC,
  detail: GitLabMergeRequestDC,
  versions: readonly GitLabMergeRequestVersionDC[],
) => {
  const specified = refs.filter((ref) => Boolean(position[`${ref}_sha`]));
  const outdated = specified.some(
    (ref) => position[`${ref}_sha`] !== detail.diff_refs?.[`${ref}_sha`],
  );
  const version = outdated
    ? versions.find((version) =>
        specified.every(
          (ref) => position[`${ref}_sha`] === version[`${ref}_commit_sha`],
        ),
      )
    : undefined;
  return { outdated, version };
};

const pairKey = (oldPath: string, newPath: string) => `${oldPath}\0${newPath}`;

const indexChanges = (changes: readonly GitLabMergeRequestChangeDC[]) => {
  const pairs = new Map<string, GitLabMergeRequestChangeDC>();
  const oldPaths = new Map<string, GitLabMergeRequestChangeDC>();
  const newPaths = new Map<string, GitLabMergeRequestChangeDC>();
  for (const change of changes) {
    pairs.set(pairKey(change.old_path, change.new_path), change);
    if (!change.new_file) oldPaths.set(change.old_path, change);
    if (!change.deleted_file) newPaths.set(change.new_path, change);
  }
  return { pairs, oldPaths, newPaths };
};

const changeIndexes = new WeakMap<
  readonly GitLabMergeRequestChangeDC[],
  ReturnType<typeof indexChanges>
>();

const usablePath = (path?: string | null) =>
  path === '/dev/null' ? null : path;

export const findDiscussionDiffChange = (
  position: GitLabNotePositionDC,
  changes: readonly GitLabMergeRequestChangeDC[],
) => {
  let index = changeIndexes.get(changes);
  if (!index) {
    index = indexChanges(changes);
    changeIndexes.set(changes, index);
  }

  const oldPath = usablePath(position.old_path);
  const newPath = usablePath(position.new_path);
  if (oldPath && newPath) return index.pairs.get(pairKey(oldPath, newPath));
  if (newPath) return index.newPaths.get(newPath);
  if (oldPath) return index.oldPaths.get(oldPath);
  return undefined;
};
