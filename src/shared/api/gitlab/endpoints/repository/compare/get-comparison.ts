import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { fetchGitlabJson } from '../../../client';
import type {
  GitLabCommitDC,
  GitLabMergeRequestChangeDC,
} from '../../../data-contracts';

export type ComparisonRefs = {
  from: string;
  to: string;
  straight: boolean;
  from_project_id?: number;
};

export interface Comparison {
  commit?: GitLabCommitDC | null;
  commits: GitLabCommitDC[];
  diffs: GitLabMergeRequestChangeDC[];
  compare_timeout?: boolean;
  compare_same_ref?: boolean;
}

export function getRepositoryComparison(
  connection: GitLabConnection,
  projectId: number,
  query: ComparisonRefs,
  signal: AbortSignal,
) {
  return fetchGitlabJson<Comparison>(
    connection,
    `/projects/${projectId}/repository/compare`,
    { query, signal, cache: 'no-store' },
  );
}
