import { GitLabApiError } from '@/shared/api/gitlab/client';
import {
  getMergeRequestStateEvents,
  getOpenMergeRequestsCreatedBefore,
} from '@/shared/api/gitlab/endpoints/merge-requests/lifecycle/auto-close';
import { mergeRequestMutations } from '@/shared/api/gitlab/mutations/merge-requests';
import {
  invalidateMergeRequestLists,
  patchMergeRequestDetail,
} from '@/shared/api/gitlab/queries/merge-requests/cache';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { isTransportError } from '@/shared/lib/query/transport-error';

// A stalled GitLab request must not prevent every subsequent check.
const withTimeout = (signal: AbortSignal) =>
  AbortSignal.any([signal, AbortSignal.timeout(60_000)]);

// GitLab omits the initial opening. Only state changes can restart the clock.
async function stillOpenSince(
  connection: GitLabConnection,
  projectId: number,
  iid: number,
  cutoff: number,
  signal: AbortSignal,
) {
  const events = await getMergeRequestStateEvents(
    connection,
    projectId,
    iid,
    withTimeout(signal),
  );
  let latest: (typeof events)[number] | undefined;
  let lastTime = -Infinity;
  for (const event of events) {
    const time = Date.parse(event.created_at);
    if (!Number.isFinite(time)) throw new Error('Invalid state event date');
    if (time >= cutoff) return false;
    if (
      !latest ||
      time > lastTime ||
      (time === lastTime && event.id > latest.id)
    ) {
      latest = event;
      lastTime = time;
    }
  }
  return !latest || latest.state === 'opened' || latest.state === 'reopened';
}

export async function closeExpiredMergeRequests(
  connection: GitLabConnection,
  projectId: number,
  cutoff: number,
  signal: AbortSignal,
) {
  let closed = 0;
  let failed = false;
  let retryAfterMs = 0;
  try {
    // Finish pagination before changing the set of open MRs.
    const requests = await getOpenMergeRequestsCreatedBefore(
      connection,
      projectId,
      cutoff,
      withTimeout(signal),
    );
    for (const mr of requests) {
      signal.throwIfAborted();
      if (
        mr.project_id !== projectId ||
        !Number.isSafeInteger(mr.iid) ||
        mr.iid <= 0 ||
        mr.state !== 'opened' ||
        mr.merged_at ||
        typeof mr.created_at !== 'string' ||
        !(Date.parse(mr.created_at) < cutoff)
      )
        continue;
      try {
        if (
          !(await stillOpenSince(connection, projectId, mr.iid, cutoff, signal))
        )
          continue;
        signal.throwIfAborted();
        const result = await mergeRequestMutations.closeMergeRequest(
          connection,
          projectId,
          mr.iid,
          withTimeout(signal),
        );
        if (result.state !== 'closed' || result.iid !== mr.iid) {
          failed = true;
          continue;
        }
        closed++;
        patchMergeRequestDetail(connection, projectId, mr.iid, result, true);
      } catch (error) {
        signal.throwIfAborted();
        // One inaccessible MR must not block other authors' requests.
        if (
          isTransportError(error) ||
          (error instanceof GitLabApiError && [401, 429].includes(error.status))
        )
          throw error;
        failed = true;
      }
    }
  } catch (error) {
    failed = true;
    if (error instanceof GitLabApiError) retryAfterMs = error.retryAfterMs ?? 0;
  } finally {
    if (closed) invalidateMergeRequestLists(connection, projectId);
  }
  return { closed, failed, retryAfterMs };
}
