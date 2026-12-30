import type { ApprovalScope } from '@/shared/api/gitlab/endpoints/projects/approvals/contracts';
import {
  gitlabConnectionKey,
  gitlabRestResourceKey,
} from '@/shared/api/gitlab/queries/core/keys';
import { refreshAfterWrite } from '@/shared/api/gitlab/queries/core/refresh-after-write';

export function refreshApprovals(scope: ApprovalScope) {
  const { connection, kind, id } = scope;
  const key = gitlabConnectionKey(connection);
  // A root-group constraint can change every project in its hierarchy.
  refreshAfterWrite({
    queryKey: [
      'merge-request-detail',
      ...key,
      ...(kind === 'projects' ? [id] : []),
    ],
  });
  refreshAfterWrite({
    queryKey: ['workspace-review', ...key],
    predicate: ({ queryKey }) =>
      queryKey[5] === 'approvals' &&
      (kind === 'groups' ||
        (queryKey[4] as { id?: number } | undefined)?.id === id),
  });
  refreshAfterWrite({
    queryKey: gitlabRestResourceKey(connection, '').slice(0, -1),
    predicate: ({ queryKey }) => {
      const path = queryKey[4];
      return (
        typeof path === 'string' &&
        (path === '/merge_requests' ||
          (/^\/projects\/\d+\/merge_requests(?:\/\d+\/approvals)?$/.test(
            path,
          ) &&
            (kind === 'groups' || path.startsWith(`/projects/${id}/`))))
      );
    },
  });
}
