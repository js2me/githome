import type { ForkScope } from '@/shared/api/gitlab/endpoints/projects/forks/contracts';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import { refreshAfterWrite } from '@/shared/api/gitlab/queries/core/refresh-after-write';
import { refreshProjectDirectory } from '@/shared/api/gitlab/queries/projects/cache';
import { refreshRepository } from '@/shared/api/gitlab/queries/repository';

export function refreshFork(scope: ForkScope, detach = false) {
  const { connection, id } = scope;
  refreshProjectDirectory(connection);
  refreshRepository(connection, id);
  if (!detach) return;
  // Unlinking also closes MRs between this project and other projects in
  // the network. Their target projects can be upstream or downstream.
  const key = gitlabConnectionKey(connection);
  refreshAfterWrite({ queryKey: ['merge-request-detail', ...key] });
  refreshAfterWrite({
    queryKey: ['gitlab-rest', ...key],
    predicate: ({ queryKey }) =>
      /^\/(?:projects\/\d+\/)?merge_requests$/.test(String(queryKey[4])),
  });
}
