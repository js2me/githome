import type { CloudRequest } from '@/shared/api/forge/cloud-client';
import type {
  ForgePage,
  ForgePullRequestRef,
} from '@/shared/api/forge/contracts';
import { readReviewedFiles } from '@/shared/lib/reviewed-files/note';
import type { Comment } from '../../comment';
import { commentsPath, repositoryPath } from '../../paths';
import { githubList } from '../list';

export const createGithubViewedNoteApi = (request: CloudRequest) => ({
  getViewedNote: async (
    ref: ForgePullRequestRef,
    username: string,
    signal: AbortSignal,
  ) => {
    let url: string | undefined = `${commentsPath(ref)}?per_page=100`;
    const login = username.toLowerCase();
    const visited = new Set<string>();
    let note: Comment | null = null;
    while (url && !visited.has(url)) {
      visited.add(url);
      const page: ForgePage<Comment> = await githubList<Comment>(
        request,
        url,
        signal,
      );
      for (const item of page.items) {
        if (
          item.user?.login.toLowerCase() === login &&
          (!note || item.id > note.id) &&
          readReviewedFiles(item.body)
        )
          note = item;
      }
      url = page.nextCursor;
    }
    return note;
  },
  saveViewedNote: async (
    ref: ForgePullRequestRef,
    body: string,
    id: number | undefined,
    signal: AbortSignal,
  ) =>
    (
      await request<Comment>(
        id == null
          ? commentsPath(ref)
          : `${repositoryPath(ref.repositoryId)}/issues/comments/${id}`,
        signal,
        { body },
        id == null ? 'POST' : 'PATCH',
      )
    ).data,
});
