import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { gitlabFetch } from '../../../client';
import type {
  GitLabMergeRequestDC,
  GitLabMergeRequestStatus,
} from '../../../data-contracts';

// Older GitLab instances and restored tabs without a project path use REST.
export async function getMergeRequestStatuses(
  connection: GitLabConnection,
  projectId: number,
  iids: readonly number[],
  signal: AbortSignal,
) {
  const statuses: Partial<Record<number, GitLabMergeRequestStatus>> = {};
  const ids = [...new Set(iids)];
  for (let i = 0; i < ids.length; i += 100) {
    signal.throwIfAborted();
    const batch = ids.slice(i, i + 100);
    const params = new URLSearchParams({
      scope: 'all',
      state: 'all',
      per_page: '100',
    });
    for (const iid of batch) params.append('iids[]', String(iid));
    const response = await gitlabFetch(
      connection,
      `/projects/${projectId}/merge_requests?${params}`,
      signal,
      { cache: 'no-store' },
    );
    const rows: GitLabMergeRequestDC[] = await response.json();
    for (const row of rows) {
      if (!batch.includes(row.iid) || !row.state) continue;
      const { state, draft, work_in_progress, detailed_merge_status } = row;
      statuses[row.iid] = {
        state,
        draft,
        work_in_progress,
        detailed_merge_status,
      };
    }
  }
  return statuses;
}
