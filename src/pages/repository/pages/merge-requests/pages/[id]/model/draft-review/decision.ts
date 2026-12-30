import { hashKey } from '@tanstack/query-core';
import { getMergeRequestApprovals } from '@/shared/api/gitlab/endpoints/merge-requests/approvals/get-merge-request-approvals';
import { getMergeRequestDetail } from '@/shared/api/gitlab/endpoints/merge-requests/get-merge-request-detail';
import {
  finishReview,
  readCompletion,
  verifyCompletion,
} from '@/shared/api/gitlab/endpoints/merge-requests/reviewers/complete';
import { reviewRevision } from '@/shared/api/gitlab/endpoints/merge-requests/versions/review-head';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import { isOnline } from '@/shared/lib/query/connectivity';
import { resolveOwnThreadsOnApprovalKey } from '@/shared/lib/storage';
import type { MergeRequestDetailVM } from '../merge-request-detail';

export type DecisionKind = 'approve' | 'requestChanges';
export interface ReviewDecision {
  kind: DecisionKind | 'reviewed';
  head: string;
  wasApproved?: boolean;
  resolvesThreads: boolean;
  current: () => boolean;
  verify: (signal: AbortSignal) => Promise<boolean>;
  apply: (signal?: AbortSignal) => Promise<boolean>;
}

export function decisionAllowed(
  detail: MergeRequestDetailVM,
  kind: ReviewDecision['kind'],
) {
  const { mrInfo: info } = detail.parentViewModel;
  const mr = info.mergeRequestDetail;
  const approval = info.mergeRequestApprovals;
  if (
    !isOnline() ||
    !mr ||
    !approval ||
    !info.currentUserId ||
    !reviewRevision(mr) ||
    !info.canReviewCurrentHead ||
    detail.localChanges.active ||
    detail.commits.selectedId ||
    info.actionInProgress ||
    detail.merge.isMerging ||
    info.currentUserQuery.error ||
    !info.mergeContext ||
    info.mergeContext.project.id !== mr.project_id ||
    info.mergeContext.mergeRequestIid !== mr.iid
  )
    return false;
  if (kind === 'approve')
    return approval.current_user_can_approve && !approval.current_user_approved;
  if (kind === 'reviewed')
    return (
      !!mr.author?.id &&
      mr.author.id !== info.currentUserId &&
      approval.approvals_available &&
      !approval.current_user_approved &&
      !info.mergeRequestReviewersQuery?.error &&
      !info.mergeRequestApprovalsQuery?.error
    );
  return (
    (approval.current_user_can_approve || approval.current_user_approved) &&
    !approval.current_user_requested_changes &&
    !!mr.author?.id &&
    mr.author?.id !== info.currentUserId
  );
}

// This option is loaded only while the review form is open. Keep the
// approver buttons independent of the optional GitLab 19.7 query.
export async function prepareCompletion(
  detail: MergeRequestDetailVM,
  signal: AbortSignal,
): Promise<ReviewDecision | undefined> {
  const info = detail.parentViewModel.mrInfo;
  const context = info.mergeContext;
  const request = info.mergeRequestDetail;
  const user = info.currentUserId;
  if (
    !context ||
    !request?.sha ||
    !context.project.path_with_namespace ||
    !user ||
    !decisionAllowed(detail, 'reviewed')
  )
    return;
  const { project, connection } = context;
  const account = hashKey(gitlabConnectionKey(connection));
  const revision = reviewRevision(request);
  const requested = info.mergeRequestApprovals?.current_user_requested_changes;
  const target = {
    connection,
    projectPath: project.path_with_namespace,
    request: { ...request, project_id: project.id },
    user,
  };
  const current = () =>
    !signal.aborted &&
    decisionAllowed(detail, 'reviewed') &&
    info.currentUserId === user &&
    info.mergeRequestDetail?.author?.id === request.author?.id &&
    info.mergeContext?.project.path_with_namespace === target.projectPath &&
    info.mergeRequestApprovals?.current_user_requested_changes === requested &&
    reviewRevision(info.mergeRequestDetail) === revision &&
    !!info.mergeContext &&
    hashKey(gitlabConnectionKey(info.mergeContext.connection)) === account;
  const expected = await readCompletion(target, signal);
  if (
    !current() ||
    !expected ||
    (expected.state === 'UNASSIGNED' &&
      !info.mergeRequestApprovals?.current_user_can_approve) ||
    (expected.state === 'REQUESTED_CHANGES') !== requested
  )
    return;
  return {
    kind: 'reviewed',
    head: request.sha,
    resolvesThreads: false,
    current,
    verify: async (active) =>
      current() &&
      (await verifyCompletion(target, expected, active)) &&
      current(),
    apply: (active) =>
      finishReview(target, expected, current, active ?? signal),
  };
}

// An approval is a separate action in GitLab, even on servers supporting
// bulk_publish. Capture the revision when the user chooses the outcome.
// Never approve the head that happens to be active after a slow publication.
export function captureDecision(
  detail: MergeRequestDetailVM,
  kind: DecisionKind,
): ReviewDecision | undefined {
  const info = detail.parentViewModel.mrInfo;
  const target = info.mergeContext;
  const request = info.mergeRequestDetail;
  if (!target || !request || !decisionAllowed(detail, kind)) return;
  const { connection, project, mergeRequestIid } = target;
  const expected = reviewRevision(request);
  const user = info.currentUserId;
  const wasApproved =
    info.mergeRequestApprovals?.current_user_approved === true;
  const account = hashKey(gitlabConnectionKey(connection));
  const resolves = () =>
    kind === 'approve' && resolveOwnThreadsOnApprovalKey.value;
  const resolvesThreads = resolves();
  const current = () => {
    const active = info.mergeContext;
    return (
      !!active &&
      hashKey(gitlabConnectionKey(active.connection)) === account &&
      user === info.currentUserId &&
      info.mergeRequestApprovals?.current_user_approved === wasApproved &&
      resolves() === resolvesThreads &&
      expected === reviewRevision(info.mergeRequestDetail) &&
      decisionAllowed(detail, kind)
    );
  };
  return {
    kind,
    head: request.sha!,
    wasApproved,
    resolvesThreads,
    current,
    verify: async (signal) => {
      if (signal.aborted || !current()) return false;
      const [latest, rights] = await Promise.all([
        getMergeRequestDetail(connection, project.id, mergeRequestIid, signal),
        getMergeRequestApprovals(
          connection,
          project,
          mergeRequestIid,
          signal,
          'no-store',
        ),
      ]);
      return (
        !signal.aborted &&
        current() &&
        reviewRevision(latest) === expected &&
        (wasApproved
          ? rights.user_has_approved === true
          : rights.user_can_approve === true &&
            !rights.user_has_approved &&
            !rights.approved_by?.some(
              ({ user: voter }) => voter.id === user,
            )) &&
        (kind !== 'requestChanges' ||
          (!!latest.author?.id && latest.author.id !== user))
      );
    },
    apply: async () =>
      current() &&
      (kind === 'approve' ? info.approve() : info.requestChanges()),
  };
}
