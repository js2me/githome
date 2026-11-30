import type { GitLabProjectDC } from '@/shared/api/gitlab';
import type {
  NavTreeGroup,
  NavTreeStore,
} from '@/shared/lib/navigation/nav-tree';

const REPOSITORY_NAV_GROUP_KIND = 'repository';

export type RepositoryNavGroup = NavTreeGroup<
  typeof REPOSITORY_NAV_GROUP_KIND,
  {
    connectionId: string;
    projectId: number;
    personalNamespace?: boolean;
    avatarUrl?: string | null;
  }
>;

export const isRepositoryNavGroup = (
  group: NavTreeGroup,
): group is RepositoryNavGroup => group.kind === REPOSITORY_NAV_GROUP_KIND;

export const repositoryGroupId = (connectionId: string, projectId: number) =>
  `repository:${connectionId}:${projectId}`;

export function upsertRepositoryGroup(
  tree: NavTreeStore,
  connectionId: string,
  projectId: number,
  projectPath?: string,
  namespaceKind?: NonNullable<GitLabProjectDC['namespace']>['kind'],
  avatarUrl?: string | null,
) {
  const id = repositoryGroupId(connectionId, projectId);
  const existing = tree.groups.find(
    (group): group is RepositoryNavGroup =>
      group.id === id && isRepositoryNavGroup(group),
  );
  const group: RepositoryNavGroup = {
    id,
    kind: REPOSITORY_NAV_GROUP_KIND,
    title: projectPath || existing?.title || '',
    payload: {
      connectionId,
      projectId,
      avatarUrl:
        avatarUrl === undefined ? existing?.payload?.avatarUrl : avatarUrl,
      personalNamespace:
        namespaceKind == null
          ? existing?.payload?.personalNamespace
          : namespaceKind === 'user',
    },
  };
  tree.upsertGroup(group);
  return id;
}
