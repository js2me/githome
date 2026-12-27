import { hashKey } from '@tanstack/query-core';
import { computed, observable, reaction } from '@xmob/core';
import {
  isMergeRequestNavItem,
  type MergeRequestNavItem,
  type MergeRequestStatus,
} from '@/features/workspace-navigation/model/workspace-tab';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import {
  createGitlabWorkspaceReviewQuery,
  type WorkspaceReviewGroup,
} from '@/shared/api/gitlab/queries/merge-requests/review/workspace';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { NavTreeStore } from '@/shared/lib/navigation/nav-tree';

function updateStatus(
  item: MergeRequestNavItem,
  status: MergeRequestStatus | undefined,
) {
  const saved = item.payload.status;
  if (
    !status ||
    (saved?.state === status.state &&
      (saved.draft ?? saved.work_in_progress) ===
        (status.draft ?? status.work_in_progress) &&
      saved.detailed_merge_status === status.detailed_merge_status)
  )
    return item;
  return { ...item, payload: { ...item.payload, status } };
}

export function createWorkspaceReviewQuery(
  {
    navTree,
    settings,
  }: { navTree: NavTreeStore; settings: { connections: GitLabConnection[] } },
  abortSignal: AbortSignal,
  isOpen: () => boolean,
) {
  const projects = computed(() => {
    const accounts = new Map(settings.connections.map((c) => [c.id, c]));
    const groups = new Map<string, WorkspaceReviewGroup & { scope: string }>();
    for (const { payload, groupId } of navTree.items.filter(
      isMergeRequestNavItem,
    )) {
      const { connectionId, projectId, projectPath, mergeRequestIid } = payload;
      const connection = accounts.get(connectionId);
      if (!connection?.gitlabUrl || !connection.gitToken) continue;
      let group = groups.get(groupId);
      if (!group) {
        group = {
          connection,
          project: { id: projectId },
          scope: hashKey([...gitlabConnectionKey(connection), projectId]),
          iids: [],
        };
        groups.set(groupId, group);
      }
      if (projectPath && !projectPath.startsWith('#'))
        group.project.path_with_namespace = projectPath;
      group.iids.push(mergeRequestIid);
    }
    return groups;
  });

  const queries = observable.map<
    string,
    ReturnType<typeof createGitlabWorkspaceReviewQuery>
  >(undefined, { deep: false });
  reaction(
    () => projects.get(),
    (groups) => {
      for (const [id, query] of queries) {
        const group = groups.get(id);
        if (group?.scope === query.scope) continue;
        query.destroy();
        queries.delete(id);
      }
      for (const [id, group] of groups) {
        if (queries.has(id)) continue;
        const query = createGitlabWorkspaceReviewQuery(
          group.scope,
          () => projects.get().get(id) ?? group,
          isOpen,
        );
        queries.set(id, query);
        query.onStatuses((statuses) => {
          // Save the colors in the existing tabs without selecting them,
          // changing visit order or re-creating a tab closed during the request.
          navTree.updateItems((item) => {
            if (item.groupId !== id || !isMergeRequestNavItem(item))
              return item;
            return updateStatus(item, statuses[item.payload.mergeRequestIid]);
          });
        });
      }
    },
    { fireImmediately: true, signal: abortSignal },
  );
  abortSignal.addEventListener(
    'abort',
    () => {
      for (const query of queries.values()) query.destroy();
    },
    { once: true },
  );
  return (item: MergeRequestNavItem) =>
    queries.get(item.groupId)?.reviewFor(item.payload.mergeRequestIid);
}
