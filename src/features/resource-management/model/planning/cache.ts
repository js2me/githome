import type { PlanningScope } from '@/shared/api/gitlab/endpoints/projects/planning/scope';
import {
  gitlabConnectionKey,
  gitlabRestResourceKey,
} from '@/shared/api/gitlab/queries/core/keys';
import { refreshAfterWrite } from '@/shared/api/gitlab/queries/core/refresh-after-write';

export function refreshPlanning(
  scope: PlanningScope,
  promoted: boolean,
  kind: 'labels' | 'milestones' | 'badges',
) {
  const { connection, id } = scope;
  const broad = scope.kind === 'groups' || promoted;
  const key = gitlabConnectionKey(connection);
  if (kind === 'badges') {
    refreshAfterWrite({
      queryKey: ['badge-summary', ...key, ...(broad ? [] : [scope.kind, id])],
    });
    return;
  }
  for (const name of ['merge-request-detail', 'merge-request-metadata'])
    refreshAfterWrite({
      queryKey: [
        name,
        ...key,
        ...(broad
          ? []
          : [name === 'merge-request-detail' ? id : scope.fullPath]),
      ],
    });
  refreshAfterWrite({
    queryKey: gitlabRestResourceKey(connection, '').slice(0, -1),
    predicate: ({ queryKey }) => {
      const path = queryKey[4];
      return (
        typeof path === 'string' &&
        /\/(?:issues|labels|milestones|merge_requests)(?:\/\d+)?$/.test(path) &&
        (broad ||
          !path.startsWith('/projects/') ||
          path.startsWith(`/projects/${id}/`))
      );
    },
  });
}
