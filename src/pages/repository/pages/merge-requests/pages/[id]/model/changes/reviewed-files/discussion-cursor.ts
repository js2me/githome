import type { GitLabDiscussionDC } from '@/shared/api/gitlab';
import {
  compareDiscussionCursors,
  type DiscussionCursor,
  readReviewedFiles,
} from '@/shared/lib/reviewed-files/note';

export interface DiscussionScrollTarget {
  discussionId: string;
  noteId: number;
}

interface DiscussionUpdate extends DiscussionScrollTarget {
  cursor: DiscussionCursor;
  own: boolean;
}

function* discussionUpdates(
  discussions: readonly GitLabDiscussionDC[],
  userId: number | null,
): Generator<DiscussionUpdate> {
  for (const { id, notes } of discussions) {
    for (const note of notes) {
      if (readReviewedFiles(note.body)) continue;

      const time = Math.max(
        Date.parse(note.updated_at) || 0,
        Date.parse(note.created_at) || 0,
      );
      if (time <= 0 || !Number.isSafeInteger(note.id) || note.id <= 0) continue;
      const cursor: DiscussionCursor = [time, note.id];
      yield {
        cursor,
        discussionId: id,
        noteId: note.id,
        own: !note.system && note.author?.id === userId,
      };
    }
  }
}

export function getDiscussionCursor(
  discussions: readonly GitLabDiscussionDC[],
  userId: number,
): DiscussionCursor | undefined {
  let latest: DiscussionCursor | undefined;
  for (const { cursor, own } of discussionUpdates(discussions, userId)) {
    if (!own && compareDiscussionCursors(cursor, latest) > 0) latest = cursor;
  }
  return latest;
}

export function getDiscussionScrollTarget(
  discussions: readonly GitLabDiscussionDC[],
  userId: number | null,
  seen?: DiscussionCursor,
): DiscussionScrollTarget | undefined {
  let firstUnread: DiscussionUpdate | undefined;
  let latest: DiscussionUpdate | undefined;
  for (const update of discussionUpdates(discussions, userId)) {
    if (compareDiscussionCursors(update.cursor, latest?.cursor) > 0)
      latest = update;
    if (
      userId !== null &&
      seen &&
      !update.own &&
      compareDiscussionCursors(update.cursor, seen) > 0 &&
      (!firstUnread ||
        compareDiscussionCursors(update.cursor, firstUnread.cursor) < 0)
    ) {
      firstUnread = update;
    }
  }
  const target = firstUnread ?? latest;
  return target && { discussionId: target.discussionId, noteId: target.noteId };
}
