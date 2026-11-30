import type { NavTreeStore } from '@/shared/lib/navigation/nav-tree';
import {
  isRepositoryNavGroup,
  type RepositoryNavGroup,
} from './repository-nav-group';
import {
  type ForgePullRequestNavItem,
  isForgePullRequestNavItem,
  isWorkspaceTab,
  type WorkspaceTab,
} from './workspace-tab';

interface NamespaceBranch {
  kind: 'namespace';
  id: string;
  label: string;
  path: string;
  connectionId: string;
  children: WorkspaceBranch[];
}

interface ProjectBranch {
  kind: 'project';
  id: string;
  label: string;
  group: RepositoryNavGroup;
  items: WorkspaceTab[];
}

interface ForgeProjectBranch {
  kind: 'forge-project';
  id: string;
  label: string;
  items: ForgePullRequestNavItem[];
}

export type WorkspaceBranch =
  | NamespaceBranch
  | ProjectBranch
  | ForgeProjectBranch;

function appendForgeProject(
  projects: Map<string, ForgeProjectBranch>,
  item: ForgePullRequestNavItem,
) {
  const { connectionId, owner, repo } = item.payload;
  const label = `${owner}/${repo}`;
  const id = JSON.stringify([
    'forge-project',
    connectionId,
    label.toLowerCase(),
  ]);
  let branch = projects.get(id);
  if (!branch) {
    branch = { kind: 'forge-project', id, label, items: [] };
    projects.set(id, branch);
  }
  branch.items.push(item);
}

function groupWorkspaceItems(items: NavTreeStore['items']) {
  const forgeProjects = new Map<string, ForgeProjectBranch>();
  const itemsByGroup = new Map<string, WorkspaceTab[]>();
  for (const item of items) {
    if (!isWorkspaceTab(item)) continue;
    if (isForgePullRequestNavItem(item)) {
      appendForgeProject(forgeProjects, item);
      continue;
    }
    const items = itemsByGroup.get(item.groupId);
    if (items) items.push(item);
    else itemsByGroup.set(item.groupId, [item]);
  }

  return { itemsByGroup, forgeProjects };
}

export function buildWorkspaceTree(
  store: Pick<NavTreeStore, 'groups' | 'items'>,
) {
  const { itemsByGroup, forgeProjects } = groupWorkspaceItems(store.items);
  const roots: WorkspaceBranch[] = [];
  const namespaces = new Map<string, NamespaceBranch>();
  for (const group of store.groups) {
    if (!isRepositoryNavGroup(group)) continue;
    const { connectionId, personalNamespace } = group.payload ?? {};
    const items = itemsByGroup.get(group.id);
    if (!items?.length || !connectionId) continue;

    const parts = group.title.split('/').filter(Boolean);
    const projectLabel = personalNamespace ? group.title : (parts.pop() ?? '');
    let children = roots;
    if (!personalNamespace) {
      let path = '';
      for (const part of parts) {
        path = path ? `${path}/${part}` : part;
        const id = `namespace:${connectionId}:${path}`;
        let branch = namespaces.get(id);
        if (!branch) {
          branch = {
            kind: 'namespace',
            id,
            label: part,
            path,
            connectionId,
            children: [],
          };
          namespaces.set(id, branch);
          children.push(branch);
        }
        children = branch.children;
      }
    }
    children.push({
      kind: 'project',
      id: group.id,
      label: projectLabel,
      group,
      items,
    });
  }
  return [...roots, ...forgeProjects.values()];
}
