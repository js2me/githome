import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import {
  fetchGitlabJson,
  GitLabApiError,
  gitlabDelete,
  gitlabFetch,
  gitlabPost,
  gitlabPut,
} from '../../../client';
import type { GitLabMergeRequestDC } from '../../../data-contracts';

export interface MergeRequestFields {
  title?: string;
  description?: string;
  lock_version?: number;
  target_branch?: string;
  assignee_ids?: number[];
  reviewer_ids?: number[];
  milestone_id?: number;
  labels?: string;
  squash?: boolean;
  allow_collaboration?: boolean;
  remove_source_branch?: boolean;
  merge_after?: string | null;
  discussion_locked?: boolean;
  state_event?: 'reopen';
}

export const createMergeRequest = (
  connection: GitLabConnection,
  projectId: number,
  fields: MergeRequestFields & {
    title: string;
    source_branch: string;
    target_branch: string;
    target_project_id?: number;
  },
) =>
  gitlabPost<GitLabMergeRequestDC>(
    connection,
    `/projects/${projectId}/merge_requests`,
    fields,
  );

export type MergeRequestOperation =
  | { type: 'edit'; fields: MergeRequestFields }
  | {
      type:
        | 'delete'
        | 'subscribe'
        | 'unsubscribe'
        | 'todo'
        | 'pipelines'
        | 'reset_time_estimate'
        | 'reset_spent_time';
    }
  | { type: 'time_estimate' | 'add_spent_time'; duration: string }
  | { type: 'rebase'; skipCI: boolean };

export async function manageMergeRequest(
  connection: GitLabConnection,
  projectId: number,
  iid: number,
  operation: MergeRequestOperation,
  signal?: AbortSignal,
): Promise<GitLabMergeRequestDC | undefined> {
  const path = `/projects/${projectId}/merge_requests/${iid}`;
  switch (operation.type) {
    case 'edit':
      return gitlabPut<GitLabMergeRequestDC>(
        connection,
        path,
        operation.fields,
      );
    case 'delete':
      await gitlabDelete(connection, path);
      return;
    case 'subscribe':
    case 'unsubscribe':
      return gitlabPost<GitLabMergeRequestDC>(
        connection,
        `${path}/${operation.type}`,
        {},
      );
    case 'todo':
      try {
        await gitlabFetch(connection, `${path}/todo`, undefined, {
          method: 'POST',
        });
      } catch (error) {
        if (!(error instanceof GitLabApiError) || error.status !== 304)
          throw error;
      }
      return;
    case 'rebase': {
      await gitlabPut(connection, `${path}/rebase`, {
        skip_ci: operation.skipCI,
      });
      // GitLab queues the operation. Never submit it again while polling.
      for (let attempt = 0; attempt < 15; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        signal?.throwIfAborted();
        const detail = await fetchGitlabJson<GitLabMergeRequestDC>(
          connection,
          path,
          {
            query: { include_rebase_in_progress: true, render_html: true },
            cache: 'no-store',
            signal,
          },
        );
        if (!detail.rebase_in_progress || attempt === 14) return detail;
      }
      return;
    }
    default:
      await gitlabPost(
        connection,
        `${path}/${operation.type}`,
        'duration' in operation ? { duration: operation.duration } : {},
      );
  }
}
