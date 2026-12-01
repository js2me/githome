import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { gitlabGraphql } from '../../../client';

export interface PipelineStageStatus {
  name: string;
  status: string;
}

interface Result {
  project?: {
    pipeline?: {
      stages?: {
        nodes?: ({
          name?: string;
          detailedStatus?: { group?: string } | null;
        } | null)[];
        pageInfo: { hasNextPage: boolean; endCursor?: string | null };
      } | null;
    } | null;
  } | null;
}

export const getPipelineStageStatuses = async (
  connection: GitLabConnection,
  projectPath: string,
  pipelineId: number,
  signal?: AbortSignal,
) => {
  const stages = new Map<string, PipelineStageStatus>();
  const cursors = new Set<string>();
  let after: string | null = null;
  for (;;) {
    const result: Result = await gitlabGraphql<Result>(
      connection,
      `query PipelineOverviewStages($path: ID!, $id: CiPipelineID!, $after: String) {
        project(fullPath: $path) {
          pipeline(id: $id) {
            stages(first: 100, after: $after) {
              nodes { name detailedStatus { group } }
              pageInfo { hasNextPage endCursor }
            }
          }
        }
      }`,
      {
        path: projectPath,
        id: `gid://gitlab/Ci::Pipeline/${pipelineId}`,
        after,
      },
      signal,
    );
    const page = result.project?.pipeline?.stages;
    for (const stage of page?.nodes ?? []) {
      const status = stage?.detailedStatus?.group;
      if (stage?.name && status) {
        stages.set(stage.name, {
          name: stage.name,
          status: status === 'success-with-warnings' ? 'success' : status,
        });
      }
    }
    const next = page?.pageInfo.hasNextPage && page.pageInfo.endCursor;
    if (!next || cursors.has(next)) return [...stages.values()];
    cursors.add(next);
    after = next;
  }
};
