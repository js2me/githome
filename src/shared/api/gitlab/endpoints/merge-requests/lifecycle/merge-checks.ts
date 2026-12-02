import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { gitlabGraphql } from '../../../client';

const query = `
  query GitHomeMergeChecks($projectPath: ID!, $iid: String!) {
    project(fullPath: $projectPath) {
      mergeRequest(iid: $iid) {
        mergeabilityChecks { identifier status }
      }
    }
  }
`;

interface MergeabilityCheck {
  identifier: string;
  status: string;
}

export async function getFailedMergeChecks(
  connection: GitLabConnection,
  projectPath: string,
  iid: number,
  signal?: AbortSignal,
): Promise<string[]> {
  const { project } = await gitlabGraphql<{
    project: {
      mergeRequest: { mergeabilityChecks: MergeabilityCheck[] } | null;
    } | null;
  }>(connection, query, { projectPath, iid: String(iid) }, signal);

  return (project?.mergeRequest?.mergeabilityChecks ?? [])
    .filter(({ status }) => status === 'FAILED')
    .map(({ identifier }) => identifier.toLowerCase());
}
