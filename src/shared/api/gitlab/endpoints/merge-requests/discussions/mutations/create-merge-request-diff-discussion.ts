import type { CreateDiffCommentInput } from '@/shared/api/forge/review-contracts';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { gitlabPost } from '../../../../client';
import type {
  GitLabDiscussionDC,
  GitLabProjectDC,
} from '../../../../data-contracts';
import { commentPosition, type DiffRefs } from '../position';

export const createMergeRequestDiffDiscussion = async (
  connection: GitLabConnection,
  project: GitLabProjectDC,
  mergeRequestIid: number,
  diffRefs: DiffRefs,
  input: CreateDiffCommentInput,
  signal?: AbortSignal,
): Promise<GitLabDiscussionDC> =>
  gitlabPost<GitLabDiscussionDC>(
    connection,
    `/projects/${project.id}/merge_requests/${mergeRequestIid}/discussions`,
    {
      body: input.body,
      position: await commentPosition(diffRefs, input),
    },
    signal,
  );
