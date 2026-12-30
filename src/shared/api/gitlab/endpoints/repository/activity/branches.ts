import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { fetchPaginatedItems } from '../../../fetch-paginated-items';

interface BranchPipeline {
  id: number;
  project_id: number;
  sha: string;
  ref: string;
  status: string;
}

interface BranchRequest {
  id: number;
  iid: number;
  source_project_id: number;
  target_project_id: number;
  source_branch: string;
  target_branch: string;
  title: string;
  state: string;
}

// scope=branches returns the latest pipeline per branch, not the full CI history.
// Load paged collections only while the branch manager is visible.
export async function listBranchPipelines(
  connection: GitLabConnection,
  projectId: number,
  signal: AbortSignal,
) {
  const rows = await fetchPaginatedItems<BranchPipeline>(
    connection,
    `/projects/${projectId}/pipelines`,
    { scope: 'branches' },
    signal,
  );
  return rows.flatMap(({ id, project_id, ref, status, sha }) =>
    project_id === projectId &&
    Number.isSafeInteger(id) &&
    id > 0 &&
    ref &&
    typeof status === 'string'
      ? [{ id, ref, status, sha }]
      : [],
  );
}

export async function listBranchRequests(
  connection: GitLabConnection,
  projectId: number,
  target: string,
  signal: AbortSignal,
) {
  const rows = await fetchPaginatedItems<BranchRequest>(
    connection,
    `/projects/${projectId}/merge_requests`,
    { state: 'opened', scope: 'all', target_branch: target },
    signal,
  );
  // Forks often have identically named branches. Never associate one of their
  // requests with a local branch based on the name alone.
  return rows.flatMap((row) =>
    row.source_project_id === projectId &&
    row.target_project_id === projectId &&
    row.state === 'opened' &&
    row.target_branch === target &&
    Number.isSafeInteger(row.iid) &&
    row.iid > 0 &&
    row.source_branch
      ? [{ ref: row.source_branch, iid: row.iid, title: row.title }]
      : [],
  );
}
