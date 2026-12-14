import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { isTransportError } from '@/shared/lib/query/transport-error';
import {
  buildGitlabPath,
  buildMergeRequestWebPath,
  gitlabWebFetch,
} from '../../client';
import type { GitLabProjectDC } from '../../data-contracts';

interface GitLabDiffMetadataDC {
  size?: number;
  real_size?: string;
  added_lines?: number;
  removed_lines?: number;
  render_overflow_warning?: boolean;
}

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

export const getMergeRequestDiffStats = async (
  connection: GitLabConnection,
  project: GitLabProjectDC,
  mergeRequestIid: number,
  versionId: number | null,
  signal: AbortSignal,
) => {
  const path = buildMergeRequestWebPath(
    project.path_with_namespace,
    mergeRequestIid,
    'diffs_metadata.json',
  );
  const query = {
    ...(versionId === null ? { diff_head: true } : { diff_id: versionId }),
    view: 'inline',
    w: 0,
  };

  try {
    const response = await gitlabWebFetch(
      connection,
      buildGitlabPath(path, query),
      signal,
      versionId === null ? { cache: 'no-store' } : undefined,
    );
    const metadata = (await response.json()) as GitLabDiffMetadataDC | null;
    if (
      !metadata ||
      !isCount(metadata.added_lines) ||
      !isCount(metadata.removed_lines)
    ) {
      return null;
    }

    const reported = /^(\d+)(\+)?$/.exec(metadata.real_size ?? '');
    const files = reported ? Number(reported[1]) : metadata.size;
    if (!isCount(files)) return null;

    const filesCapped = Boolean(reported?.[2]);
    return {
      files,
      filesCapped,
      additions: metadata.added_lines,
      deletions: metadata.removed_lines,
      partial: filesCapped || metadata.render_overflow_warning === true,
    };
  } catch (error) {
    signal.throwIfAborted();
    if (isTransportError(error)) throw error;
    return null;
  }
};
