import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import {
  type GitLabMergeRequestDC,
  type GitLabProjectDC,
  gitlabApi,
} from '@/shared/api/gitlab';
import { gitlabFetch } from '@/shared/api/gitlab/client';
import { getMergeRequestDiscussions } from '@/shared/api/gitlab/endpoints/merge-requests/discussions/queries/get-merge-request-discussions';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { createAiReviewContext } from '../review-context';
import {
  type AiLatestReview,
  collectReviewDiff,
  hasCompleteReviewDiff,
  probeReviewHeadFile,
  readCoherentReview,
  requireAiReviewContext,
} from '../review-snapshot';
import { AI_DISCUSSION_REPORT_LIMIT } from '../types';
import { readGitlabPipelineReport } from './gitlab-pipeline';

const fileCount = (count: string | undefined) =>
  count && /^\d+$/.test(count) ? Number(count) : undefined;

export const gitlabReviewHeadKey = ({
  diff_refs,
  source_project_id,
  source_branch,
  state,
}: GitLabMergeRequestDC) =>
  JSON.stringify([
    diff_refs?.head_sha,
    diff_refs?.base_sha,
    diff_refs?.start_sha,
    source_project_id,
    source_branch,
    state,
  ]);

export async function readGitlabReviewDiscussions(
  connection: GitLabConnection,
  project: Pick<GitLabProjectDC, 'id'>,
  iid: number,
  signal: AbortSignal,
) {
  const discussions = await getMergeRequestDiscussions(
    connection,
    project,
    iid,
    signal,
  );
  const included: string[] = [];
  let length = 0;
  for (const { id, notes } of discussions) {
    const thread = JSON.stringify({
      id,
      notes: notes.map(
        ({ id, body, author, created_at, resolved, position, system }) => ({
          id,
          body,
          author: author?.username ?? author?.name,
          created_at,
          resolved,
          position,
          system,
        }),
      ),
    });
    length += thread.length + 1;
    if (length > AI_DISCUSSION_REPORT_LIMIT - 100) {
      return `{"truncated":true,"discussions":[${included.join(',')}]}`;
    }
    included.push(thread);
  }
  return `{"truncated":false,"discussions":[${included.join(',')}]}`;
}

export async function loadLatestGitlabAiReview(
  connection: GitLabConnection,
  project: GitLabProjectDC,
  iid: number,
  signal: AbortSignal,
  publish?: (head: GitLabMergeRequestDC) => void,
): Promise<AiLatestReview> {
  const path = `/projects/${project.id}/merge_requests/${iid}/diffs`;
  const { head, diff } = await readCoherentReview(
    () => gitlabApi.getMergeRequestDetail(connection, project, iid, signal),
    () =>
      collectReviewDiff(async (cursor) => {
        const params = new URLSearchParams({
          page: cursor ?? '1',
          per_page: '100',
          unidiff: 'true',
        });
        const response = await gitlabFetch(
          connection,
          `${path}?${params}`,
          signal,
          { cache: 'no-store' },
        );
        const next = response.headers.get('x-next-page');
        return {
          items: (await response.json()) as ReviewFileChange[],
          nextCursor: next && /^[1-9]\d*$/.test(next) ? next : undefined,
        };
      }, signal),
    (mr) => JSON.stringify([gitlabReviewHeadKey(mr), mr.sha]),
    signal,
  );
  if (
    head.sha &&
    head.diff_refs?.head_sha &&
    head.sha.toLowerCase() !== head.diff_refs.head_sha.toLowerCase()
  ) {
    throw new LocalizedError('review.preparingDiff');
  }
  let sourceRepository: string | undefined;
  if (head.state === 'opened' && head.source_project_id) {
    if (head.source_project_id === project.id) {
      sourceRepository = project.path_with_namespace;
    } else {
      // A fork MR must never be pushed to the target project's branch.
      try {
        sourceRepository = (
          await gitlabApi.getProject(connection, head.source_project_id, signal)
        ).path_with_namespace;
      } catch {
        signal.throwIfAborted();
      }
    }
  }
  const context = requireAiReviewContext(
    createAiReviewContext({
      connection,
      repository: project.path_with_namespace,
      projectId: project.id,
      number: iid,
      revision: head.diff_refs?.head_sha,
      baseRevision: head.diff_refs?.base_sha || head.diff_refs?.start_sha,
      reviewUrl: head.web_url,
      sourceRepository,
      sourceBranch: head.source_branch,
      canPush: Boolean(sourceRepository),
      title: head.title,
      description: head.description,
    }),
  );
  const projectId = head.source_project_id ?? project.id;
  const sha = context.workspace.revision;
  publish?.(head);
  return {
    context,
    changes: diff.changes,
    complete: hasCompleteReviewDiff(
      diff.changes,
      fileCount(head.changes_count),
      diff.reachedEnd,
    ),
    readDiscussions: (turnSignal) =>
      readGitlabReviewDiscussions(connection, project, iid, turnSignal),
    readPipeline: (turnSignal) =>
      readGitlabPipelineReport(
        connection,
        project.id,
        head.head_pipeline,
        turnSignal,
      ),
    loadHeadFile: (file) =>
      probeReviewHeadFile(
        async () =>
          (
            await gitlabFetch(
              connection,
              `/projects/${projectId}/repository/files/${encodeURIComponent(file)}/raw?ref=${encodeURIComponent(sha)}`,
              signal,
            )
          ).text(),
        async () => {
          const response = await gitlabFetch(
            connection,
            `/projects/${projectId}/repository/commits/${encodeURIComponent(sha)}`,
            signal,
          );
          const commit = (await response.json()) as { id?: string };
          return commit.id?.toLowerCase() === sha.toLowerCase();
        },
        signal,
      ),
  };
}
