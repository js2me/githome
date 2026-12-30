import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { gitlabFetch, gitlabGraphql } from '../../../client';

export type TodoTarget = {
  projectId: number;
  projectPath: string;
  iid: number;
  mergeRequestId: number;
  userId: number;
};

interface Lookup {
  currentUser?: { id: string };
  project?: {
    id: string;
    mergeRequest?: {
      id: string;
      iid: string;
      currentUserTodos?: {
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
        nodes: Array<{
          id: string;
          author: { id: string };
          state: string;
          action: string;
          note: { id: string } | null;
        }>;
      };
    };
  };
}

const lookup = `query MyMergeRequestTodo($path: ID!, $iid: String!, $after: String) {
  currentUser { id }
  project(fullPath: $path) {
    id
    mergeRequest(iid: $iid) {
      id iid
      currentUserTodos(state: pending, first: 100, after: $after) {
        pageInfo { hasNextPage endCursor }
        nodes { id state action author { id } note { id } }
      }
    }
  }
}`;

const changed = () => new LocalizedError('mrManage.todoChanged');

// A mention, a review request and a note reminder may coexist on one MR.
// Only offer to finish the signed-in user's manual reminder for the MR itself.
export async function findMyTodo(
  connection: GitLabConnection,
  target: TodoTarget,
  signal: AbortSignal,
): Promise<number | undefined> {
  const cursors = new Set<string>();
  let after: string | null = null;
  while (true) {
    signal.throwIfAborted();
    const data: Lookup = await gitlabGraphql<Lookup>(
      connection,
      lookup,
      { path: target.projectPath, iid: String(target.iid), after },
      signal,
    );
    signal.throwIfAborted();
    const user = `gid://gitlab/User/${target.userId}`;
    const mr = data.project?.mergeRequest;
    const page = mr?.currentUserTodos;
    if (
      data.currentUser?.id !== user ||
      data.project?.id !== `gid://gitlab/Project/${target.projectId}` ||
      !mr ||
      (mr.id !== `gid://gitlab/MergeRequest/${target.mergeRequestId}` &&
        mr.id !== String(target.mergeRequestId)) ||
      mr.iid !== String(target.iid) ||
      !page ||
      !Array.isArray(page.nodes)
    )
      throw changed();
    const todo = page.nodes.find(
      (item) =>
        item?.action === 'marked' &&
        item.state === 'pending' &&
        item.author?.id === user &&
        item.note === null,
    );
    if (todo) {
      const value = /^(?:gid:\/\/gitlab\/Todo\/)?([1-9]\d*)$/.exec(todo.id);
      if (!value || !Number.isSafeInteger(Number(value[1]))) throw changed();
      return Number(value[1]);
    }
    if (!page.pageInfo?.hasNextPage) return;
    after = page.pageInfo.endCursor;
    if (!after || cursors.has(after)) throw changed();
    cursors.add(after);
  }
}

export async function finishMyTodo(
  connection: GitLabConnection,
  target: TodoTarget,
  id: number,
  signal: AbortSignal,
  current: () => boolean,
) {
  if (!current() || !(id > 0) || !Number.isSafeInteger(id)) throw changed();
  const pending = await findMyTodo(connection, target, signal);
  signal.throwIfAborted();
  if (!current() || pending !== id) throw changed();
  const response = await gitlabFetch(
    connection,
    `/todos/${id}/mark_as_done`,
    signal,
    {
      method: 'POST',
      redirect: 'error',
    },
  );
  const done = await response.json();
  if (done?.id !== id || done?.state !== 'done') throw changed();
}
