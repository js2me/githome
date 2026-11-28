import type { GitLabDiscussionDC, GitLabNoteDC } from '@/shared/api/gitlab';

import { readReviewedFiles } from '@/shared/lib/reviewed-files/note';

export const findReviewedFilesNote = (
  discussions: GitLabDiscussionDC[],
  userId: number | null,
) => {
  let latest: GitLabNoteDC | undefined;
  if (userId !== null) {
    for (const discussion of discussions) {
      const note = discussion.notes[0];
      if (
        discussion.individual_note &&
        note?.author?.id === userId &&
        !note.system &&
        (!latest || note.id > latest.id) &&
        readReviewedFiles(note.body)
      ) {
        latest = note;
      }
    }
  }

  return latest;
};
