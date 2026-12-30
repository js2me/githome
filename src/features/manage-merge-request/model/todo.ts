import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import {
  findMyTodo,
  type TodoTarget,
} from '@/shared/api/gitlab/endpoints/merge-requests/todos/my-todo';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';

type Scope = TodoTarget & { connection: GitLabConnection };
export type PendingTodo = { id: number; userId: number };

function key(scope: Scope) {
  const { connection, projectId, userId, iid, mergeRequestId } = scope;
  return JSON.stringify([
    connection.id,
    connection.gitlabUrl,
    connection.credentialsRevision,
    projectId,
    userId,
    iid,
    mergeRequestId,
  ]);
}

export class TodoLookup {
  @observable accessor loading = false;
  @observableRef private accessor found:
    | (PendingTodo & { scope: string })
    | undefined;
  private controller?: AbortController;

  constructor(
    private readonly scope: () => Scope | undefined,
    private readonly unmountSignal: AbortSignal,
  ) {}

  get pending(): PendingTodo | undefined {
    const scope = this.scope();
    if (scope && this.found?.scope === key(scope)) return this.found;
    return undefined;
  }

  @actionBound async setOpen(open: boolean) {
    this.controller?.abort();
    this.loading = false;
    if (!open || this.unmountSignal.aborted) return;
    this.found = undefined;
    const target = this.scope();
    if (!target) return;
    const scope = key(target);
    this.controller = new AbortController();
    const signal = AbortSignal.any([
      this.unmountSignal,
      this.controller.signal,
    ]);
    this.loading = true;
    try {
      const id = await findMyTodo(target.connection, target, signal);
      if (!signal.aborted && id)
        runInAction(() => {
          this.found = { id, userId: target.userId, scope };
        });
    } catch {
      // The idempotent REST action remains usable when GraphQL is unavailable.
    } finally {
      if (!signal.aborted)
        runInAction(() => {
          this.loading = false;
        });
    }
  }
}
