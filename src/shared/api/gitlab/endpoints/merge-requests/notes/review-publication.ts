import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { gitlabFetch, gitlabPostNoContent } from '../../../client';
import { saveMergeRequestNote } from './save-merge-request-note';

interface Publication {
  connection: GitLabConnection;
  root: string;
  projectId: number;
  iid: number;
  ids: number[];
  summary: string;
  byIds: boolean;
  signal: AbortSignal;
  recheck: (id: number) => Promise<void>;
}

export async function publishReview({
  connection,
  root,
  projectId,
  iid,
  ids,
  summary,
  byIds,
  signal,
  recheck,
}: Publication) {
  if (byIds) {
    await gitlabPostNoContent(
      connection,
      `${root}/bulk_publish`,
      {
        ids,
        note: summary.trim() ? summary : undefined,
      },
      signal,
    );
    return;
  }

  // The caller checked the full set immediately before the first request.
  // For later notes, recheck each one after the previous network round trip.
  for (const [index, id] of ids.entries()) {
    if (index > 0) {
      try {
        await recheck(id);
      } catch {
        // A partial publication must refresh discussions even if a later
        // draft changed in another client.
        throw new LocalizedError('draftReview.publishFailed');
      }
    }
    signal.throwIfAborted();
    await gitlabFetch(connection, `${root}/${id}/publish`, signal, {
      method: 'PUT',
    });
  }

  if (summary.trim()) {
    signal.throwIfAborted();
    await saveMergeRequestNote(
      connection,
      projectId,
      iid,
      summary,
      undefined,
      signal,
    );
  }
}
