import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import {
  type GitLabMergeRequestDC,
  type GitLabMergeRequestVersionDC,
  type GitLabProjectDC,
  gitlabApi,
} from '@/shared/api/gitlab';
import { reconstructFilePatch } from '@/shared/lib/diff/synthesis/reconstruct-file-patch';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { DiffVersionHistory } from '@/shared/ui/git-diff/model/side-by-side/comparison';
import { getVersionLabel } from './diff-version-picker';

const findFile = (changes: ReviewFileChange[], file: ReviewFileChange) => {
  const { old_path: oldPath, new_path: newPath } = file;
  return (
    changes.find(
      (change) => change.old_path === oldPath && change.new_path === newPath,
    ) ??
    changes.find((change) => change.new_path === newPath) ??
    changes.find((change) => change.new_path === oldPath) ??
    changes.find(
      (change) => change.old_path === newPath || change.old_path === oldPath,
    )
  );
};

export const getDiffVersionHistory = (
  connection: GitLabConnection,
  project: GitLabProjectDC,
  mergeRequest: GitLabMergeRequestDC,
  versions: GitLabMergeRequestVersionDC[],
  selectedId: number | null,
): DiffVersionHistory => ({
  versions: versions.map((version, index) => ({
    id: index === 0 ? null : version.id,
    label: getVersionLabel(version, index, versions.length),
  })),
  currentId: selectedId === versions[0]?.id ? null : selectedId,
  async load(id, file, signal) {
    const version =
      id === null ? null : versions.find((item) => item.id === id);
    if (id !== null && !version) return undefined;
    const changes = await gitlabApi.getMergeRequestChanges(
      connection,
      project,
      mergeRequest.iid,
      id,
      version,
      signal,
      mergeRequest,
    );
    const change = findFile(changes, file);
    if (!change) return undefined;

    const baseRef = version
      ? version.base_commit_sha
      : mergeRequest.diff_refs?.base_sha;
    const headRef = version
      ? version.head_commit_sha
      : mergeRequest.diff_refs?.head_sha;
    const source = { change, baseRef, headRef };
    if (change.diff?.trim() || change.too_large) return source;

    const patch = await reconstructFilePatch(
      change,
      baseRef,
      headRef,
      (path, ref) =>
        gitlabApi.getRepositoryFileContent(
          connection,
          project.id,
          path,
          ref,
          signal,
          true,
        ),
      signal,
    );
    return patch === undefined
      ? source
      : { ...source, change: { ...change, diff: patch } };
  },
});
