import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import { badgeSummary } from '@/shared/api/gitlab/endpoints/projects/badges/read';
import type { PlanningScope } from '@/shared/api/gitlab/endpoints/projects/planning/scope';
import { createGitlabApiQuery } from '@/shared/api/gitlab/queries/core/create-query';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';

type Props = Omit<PlanningScope, 'connection'>;
export class BadgeSummaryVM extends WorkspaceVM<Props> {
  readonly badges = createGitlabApiQuery<
    Awaited<ReturnType<typeof badgeSummary>>,
    Props
  >({
    globals: this.globals,
    abortSignal: this.unmountSignal,
    params: () => {
      const { kind, id, fullPath } = this.payload;
      const active = this.globals.stores.settings.activeConnection;
      return id &&
        fullPath &&
        (!active?.provider || active.provider === 'gitlab')
        ? { kind, id, fullPath }
        : false;
    },
    queryKey: ({ connection, id, kind, fullPath }) => [
      'badge-summary',
      ...gitlabConnectionKey(connection),
      kind,
      id,
      fullPath,
    ],
    queryFn: ({ signal, ...scope }) => badgeSummary(scope, signal),
    queryOptions: { staleTime: 60_000, retry: false },
  });
}
