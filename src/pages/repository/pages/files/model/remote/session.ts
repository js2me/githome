import { actionBound, observableShallow, reaction } from '@xmob/core';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { CommitQueue } from './queue';

// The route unmounts when another tab is selected. Keep staged content only
// in memory and discard it when its tab or credentials go away.
const sessions = new WeakMap<Workspace, FileQueues>();
const account = (connection: GitLabConnection) =>
  JSON.stringify(gitlabConnectionKey(connection));

class FileQueues {
  @observableShallow private accessor entries = new Map<
    string,
    { tab: string; account: string; queue: CommitQueue }
  >();

  constructor({ stores, navigation }: Workspace) {
    navigation.files.queues.register(() =>
      Array.from(this.entries.values(), ({ tab, queue }) => ({
        tab,
        base: queue.base,
        branch: queue.branch.trim() || queue.base || '',
        count: queue.actions.length,
        sending: queue.sending,
      })),
    );
    if (typeof window !== 'undefined') {
      // Keep staged edits protected even while another project tab is active.
      const warn = (event: BeforeUnloadEvent) => {
        event.preventDefault();
        event.returnValue = true;
      };
      reaction(
        () =>
          [...this.entries.values()].some(
            ({ queue }) => queue.actions.length > 0,
          ),
        (pending) => {
          if (pending) window.addEventListener('beforeunload', warn);
          else window.removeEventListener('beforeunload', warn);
        },
      );
    }
    reaction(
      () => ({
        tabs: new Set(stores.navTree.items.map((item) => item.id)),
        accounts: new Set(stores.settings.connections.map(account)),
      }),
      ({ tabs, accounts }) => {
        for (const [key, entry] of this.entries)
          if (!tabs.has(entry.tab) || !accounts.has(entry.account))
            this.entries.delete(key);
      },
    );
  }
  get(key: string) {
    return this.entries.get(key)?.queue;
  }
  @actionBound set(
    key: string,
    tab: string,
    connection: GitLabConnection,
    queue: CommitQueue,
  ) {
    this.entries.set(key, { tab, account: account(connection), queue });
  }
}

export function fileQueues(workspace: Workspace) {
  let session = sessions.get(workspace);
  if (!session) {
    session = new FileQueues(workspace);
    sessions.set(workspace, session);
  }
  return session;
}
