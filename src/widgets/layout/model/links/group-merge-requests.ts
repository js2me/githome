import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import { resolveGitlabProjectLink } from '@/shared/lib/gitlab/connection/resolve-project-link';
import { parseMergeRequestsLocation } from '@/shared/lib/gitlab/links/merge-request';
import { accountQuery } from '@/shared/lib/navigation/account-location';

export function groupMergeRequestTarget(workspace: Workspace, link: string) {
  const location = parseMergeRequestsLocation(link, 'group');
  if (!location) return;
  const { settings } = workspace.stores;
  const { connection, projectPath } = resolveGitlabProjectLink(
    location,
    settings.connections,
    settings.activeId,
  );
  // Resolve the configured installation prefix first. A project may itself be inside a subgroup called "groups".
  if (!projectPath.startsWith('groups/')) return;
  const groupPath = projectPath.slice('groups/'.length);
  if (
    !groupPath ||
    groupPath.split('/').some((part) => part === '-' || !/^[\w.-]+$/.test(part))
  )
    return;
  const { author, search, state, filters } = location;
  return {
    groupPath,
    query: {
      ...accountQuery(connection.id),
      tab: 'merge-requests',
      state,
      q: search,
      author,
      ...filters,
    },
  };
}
