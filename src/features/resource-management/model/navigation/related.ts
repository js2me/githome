import type { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import type { ResourceKind } from '@/shared/api/gitlab/endpoints/projects/management';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import {
  normalizeGitlabBaseUrl,
  parseWebUrl,
} from '@/shared/lib/gitlab/links/gitlab-url';
import { accountQuery } from '@/shared/lib/navigation/account-location';

export type Navigate = (action: () => void) => void;
export interface Related {
  scope: {
    connection: GitLabConnection;
    kind: ResourceKind;
    id: number;
    fullPath: string;
  };
  name: string;
  filter: 'labels' | 'milestone';
}
export function relatedLink(
  { scope, name, filter }: Related,
  kind: 'issues' | 'closed' | 'merges',
) {
  const url = parseWebUrl(normalizeGitlabBaseUrl(scope.connection.gitlabUrl));
  if (!url || url.username || url.password || url.search || url.hash) return;
  const parts = scope.fullPath.split('/');
  if (parts.some((part) => !part || part === '.' || part === '..')) return;
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/${scope.kind === 'groups' ? 'groups/' : ''}${parts.map(encodeURIComponent).join('/')}/-/${kind === 'merges' ? 'merge_requests' : 'issues'}`;
  url.searchParams.set('state', kind === 'closed' ? 'closed' : 'opened');
  url.searchParams.set(
    filter === 'labels' ? 'label_name[]' : 'milestone_title',
    name,
  );
  return url.href;
}
export function openRelatedRequests(
  globals: WorkspaceVM['globals'],
  { scope, name, filter }: Related,
  navigate: Navigate,
) {
  const { routes, stores } = globals;
  const { connection, id, kind, fullPath } = scope;
  const query = { ...accountQuery(connection.id), [filter]: name };
  navigate(() => {
    if (stores.settings.activeId !== connection.id) return;
    if (kind === 'groups')
      void routes.group.open(
        { groupPath: fullPath },
        { mergeQuery: false, query: { ...query, tab: 'merge-requests' } },
      );
    else
      void routes.mergeRequests.open(
        { projectId: String(id) },
        { mergeQuery: false, query },
      );
  });
}
