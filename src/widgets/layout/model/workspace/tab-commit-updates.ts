import {
  hashKey,
  QueryObserver,
  type QueryObserverOptions,
} from '@tanstack/query-core';
import { observable, reaction, runInAction } from '@xmob/core';
import { queryClient } from 'mobx-tanstack-query/preset';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import {
  activeWorkspaceTabId,
  isForgePullRequestNavItem,
  isMergeRequestNavItem,
} from '@/features/workspace-navigation/model/workspace-tab';
import { bindForgeAccount } from '@/shared/api/forge/adapter';
import type { ForgeConnection } from '@/shared/api/forge/connection';
import type { ForgePullRequest } from '@/shared/api/forge/contracts';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';
import { getMergeRequestDetail } from '@/shared/api/gitlab/endpoints/merge-requests/get-merge-request-detail';
import { mergeRequestDetailKey } from '@/shared/api/gitlab/queries/merge-requests/detail-key';
import { forgePullRequestKey } from '@/shared/lib/forge/keys';
import { isMobileWorkbench } from '@/shared/ui/workbench/model/mobile-layout';

const pollIntervalMs = 60_000;

function headQuery<T>(
  options: QueryObserverOptions<T, Error, string | undefined>,
) {
  return {
    key: hashKey(options.queryKey),
    watch(onHead: (sha: string) => void) {
      const observer = new QueryObserver(queryClient, {
        ...options,
        staleTime: 10_000,
        refetchInterval: pollIntervalMs,
        refetchIntervalInBackground: import.meta.env.VITE_ELECTRON === true,
        retry: false,
      });
      const initial = observer.getCurrentResult().data;
      if (initial) onHead(initial);
      return observer.subscribe(({ data }) => {
        if (data) onHead(data);
      });
    },
  };
}

function tabQuery(
  item: Workspace['stores']['navTree']['items'][number],
  account: ForgeConnection,
) {
  if (isMergeRequestNavItem(item) && account.gitlabUrl !== undefined) {
    const { projectId, mergeRequestIid } = item.payload;
    const connection = {
      ...account,
      gitlabUrl: account.gitlabUrl.trim(),
      gitToken: account.gitToken.trim(),
    };
    if (!connection.gitlabUrl || !connection.gitToken) return;
    return headQuery<GitLabMergeRequestDC>({
      queryKey: mergeRequestDetailKey(connection, projectId, mergeRequestIid),
      queryFn: ({ signal }) =>
        getMergeRequestDetail(connection, projectId, mergeRequestIid, signal),
      select: (mr) => mr.sha || mr.diff_refs?.head_sha,
    });
  }
  if (isForgePullRequestNavItem(item) && account.gitlabUrl === undefined) {
    const session = bindForgeAccount(account);
    if (!session) return;
    const { owner, repo, number } = item.payload;
    const ref = { repositoryId: `${owner}/${repo}`, number };
    return headQuery<ForgePullRequest>({
      queryKey: forgePullRequestKey(session, ref),
      queryFn: ({ signal }) => session.adapter.getPullRequest(ref, signal),
      select: (pr) => pr.revision?.head,
    });
  }
}

export class TabCommitUpdates {
  private readonly heads = observable.map<
    string,
    { latest: string; seen: string }
  >(undefined, { deep: false });

  hasUnread(id: string) {
    const head = this.heads.get(id);
    return head !== undefined && head.latest !== head.seen;
  }

  connect(workspace: Workspace, signal: AbortSignal) {
    if (signal.aborted) return;
    const { navTree, settings } = workspace.stores;
    const activeId = () => activeWorkspaceTabId(workspace);
    const watches = new Map<string, { key: string; stop: () => void }>();

    reaction(
      () => {
        // The mobile footer shows only the current tab. Keep that review live
        // without fetching every saved MR and PR for invisible badges.
        const mobile = isMobileWorkbench();
        const current = mobile ? activeId() : null;
        const accounts = new Map(settings.allConnections.map((a) => [a.id, a]));
        const targets = new Map<
          string,
          NonNullable<ReturnType<typeof tabQuery>>
        >();
        for (const item of navTree.items) {
          if (mobile && item.id !== current) continue;
          if (!isMergeRequestNavItem(item) && !isForgePullRequestNavItem(item))
            continue;
          const account = accounts.get(item.payload.connectionId);
          const query = account && tabQuery(item, account);
          if (query) targets.set(item.id, query);
        }
        return targets;
      },
      (targets) => {
        for (const [id, watch] of watches) {
          if (targets.get(id)?.key === watch.key) continue;
          watch.stop();
          watches.delete(id);
          this.heads.delete(id);
        }
        for (const [id, { key, watch }] of targets) {
          if (watches.has(id)) continue;
          const stop = watch((latest) =>
            runInAction(() => {
              const previous = this.heads.get(id);
              if (previous?.latest === latest) return;
              const seen =
                activeId() === id ? latest : (previous?.seen ?? latest);
              this.heads.set(id, { latest, seen });
            }),
          );
          watches.set(id, { key, stop });
        }
      },
      { fireImmediately: true, signal },
    );
    reaction(
      activeId,
      (id) => {
        if (!id) return;
        const head = this.heads.get(id);
        if (head && head.latest !== head.seen)
          this.heads.set(id, { latest: head.latest, seen: head.latest });
      },
      { signal },
    );
    signal.addEventListener(
      'abort',
      () => {
        for (const { stop } of watches.values()) stop();
        watches.clear();
        runInAction(() => this.heads.clear());
      },
      { once: true },
    );
  }
}
