import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { gitlabGraphql, gitlabPostNoContent } from '../../../client';
import type { GitLabMergeRequestDC } from '../../../data-contracts';
import { getMergeRequestApprovals } from '../approvals/get-merge-request-approvals';
import { getMergeRequestDetail } from '../get-merge-request-detail';
import { reviewRevision } from '../versions/review-head';
import { reviewSupport } from '../versions/review-support';

export interface ReviewTarget {
  connection: GitLabConnection;
  projectPath: string;
  request: GitLabMergeRequestDC & { project_id: number };
  user: number;
}
interface ReviewState {
  currentUser?: { id: string };
  project?: {
    id: string;
    mergeRequest?: {
      id: string;
      iid: string;
      diffHeadSha: string;
      allowsMultipleReviewers: boolean;
      userPermissions?: { createNote: boolean };
      reviewers?: {
        pageInfo: { hasNextPage: boolean };
        nodes: Array<{
          id: string;
          mergeRequestInteraction?: {
            reviewState: string;
            approved: boolean;
            updatedAt: string | null;
          };
        }>;
      };
    };
  };
}

const lookup = `query MyReviewState($path: ID!, $iid: String!) {
  currentUser { id }
  project(fullPath: $path) {
    id
    mergeRequest(iid: $iid) {
      id iid diffHeadSha allowsMultipleReviewers
      userPermissions { createNote }
      reviewers(first: 100) {
        pageInfo { hasNextPage }
        nodes { id mergeRequestInteraction { reviewState approved updatedAt } }
      }
    }
  }
}`;

async function readState(
  { connection, projectPath, request, user }: ReviewTarget,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const data = await gitlabGraphql<ReviewState>(
    connection,
    lookup,
    { path: projectPath, iid: String(request.iid) },
    signal,
  );
  signal.throwIfAborted();
  const actor = `gid://gitlab/User/${user}`;
  const mr = data.project?.mergeRequest;
  const page = mr?.reviewers;
  if (
    data.currentUser?.id !== actor ||
    data.project?.id !== `gid://gitlab/Project/${request.project_id}` ||
    !mr ||
    (mr.id !== String(request.id) &&
      mr.id !== `gid://gitlab/MergeRequest/${request.id}`) ||
    mr.iid !== String(request.iid) ||
    mr.diffHeadSha !== request.sha ||
    mr.userPermissions?.createNote !== true ||
    !page ||
    !Array.isArray(page.nodes) ||
    page.pageInfo?.hasNextPage !== false ||
    page.nodes.some((node) => !node?.id) ||
    new Set(page.nodes.map((node) => node.id)).size !== page.nodes.length
  )
    return;
  const own = page.nodes.find((node) => node.id === actor);
  if (!own) {
    if (
      page.nodes.length >= 100 ||
      (page.nodes.length && mr.allowsMultipleReviewers !== true)
    )
      return;
    return { state: 'UNASSIGNED', updatedAt: null };
  }
  const interaction = own.mergeRequestInteraction;
  if (
    interaction?.approved !== false ||
    !interaction.reviewState ||
    (interaction.updatedAt !== null &&
      (typeof interaction.updatedAt !== 'string' ||
        !Number.isFinite(Date.parse(interaction.updatedAt))))
  )
    return;
  return { state: interaction.reviewState, updatedAt: interaction.updatedAt };
}

// A completed review is distinct from an approval and can lift a previous
// request for changes. Check the user's own state, not the MR's aggregate.
export async function readCompletion(
  target: ReviewTarget,
  signal: AbortSignal,
) {
  const { request, user, connection } = target;
  if (
    !Number.isSafeInteger(request.project_id) ||
    request.project_id <= 0 ||
    !Number.isSafeInteger(request.iid) ||
    request.iid <= 0 ||
    !Number.isSafeInteger(request.id) ||
    request.id <= 0 ||
    !Number.isSafeInteger(user) ||
    user <= 0 ||
    !request.author?.id ||
    !target.projectPath?.trim() ||
    request.author.id === user ||
    !reviewRevision(request) ||
    (await reviewSupport(connection, signal)) !== 'modern'
  )
    return;
  const own = await readState(target, signal);
  if (
    !own ||
    ![
      'UNASSIGNED',
      'UNREVIEWED',
      'REVIEW_STARTED',
      'UNAPPROVED',
      'REQUESTED_CHANGES',
    ].includes(own.state)
  )
    return;
  return own;
}

type Completion = NonNullable<Awaited<ReturnType<typeof readCompletion>>>;

export async function verifyCompletion(
  target: ReviewTarget,
  expected: Completion,
  signal: AbortSignal,
) {
  const { connection, request, user } = target;
  const [latest, approval, state] = await Promise.all([
    getMergeRequestDetail(connection, request.project_id, request.iid, signal),
    getMergeRequestApprovals(
      connection,
      { id: request.project_id },
      request.iid,
      signal,
      'no-store',
    ),
    readCompletion(target, signal),
  ]);
  return (
    !signal.aborted &&
    !!state &&
    state.state === expected.state &&
    state.updatedAt === expected.updatedAt &&
    latest.author?.id === request.author?.id &&
    reviewRevision(latest) === reviewRevision(request) &&
    approval.user_has_approved !== true &&
    !approval.approved_by?.some(({ user: voter }) => voter.id === user) &&
    (approval.user_has_approved === false ||
      Array.isArray(approval.approved_by)) &&
    (expected.state !== 'UNASSIGNED' || approval.user_can_approve === true)
  );
}

export async function finishReview(
  target: ReviewTarget,
  expected: Completion,
  current: () => boolean,
  signal: AbortSignal,
) {
  const { connection, request } = target;
  if (
    !current() ||
    !(await verifyCompletion(target, expected, signal)) ||
    !current()
  )
    return false;
  signal.throwIfAborted();
  // Never omit ids: on older releases, or with an omitted list, this
  // endpoint publishes ALL drafts, including edits made in another tab.
  await gitlabPostNoContent(
    connection,
    `/projects/${request.project_id}/merge_requests/${request.iid}/draft_notes/bulk_publish`,
    { ids: [], reviewer_state: 'reviewed' },
    signal,
  );
  // 204 alone does not mean GitLab actually assigned this reviewer.
  return (await readState(target, signal))?.state === 'REVIEWED';
}
