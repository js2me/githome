import type { NavTreeStore } from '@/shared/lib/navigation/nav-tree';
import {
  isRepositoryNavGroup,
  type RepositoryNavGroup,
} from './repository-nav-group';
import { isWorkspaceTab, type WorkspaceTab } from './workspace-tab';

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

export type WorkspaceBranch = NamespaceBranch | ProjectBranch;

export function buildWorkspaceTree(
  store: Pick<NavTreeStore, 'groups' | 'items'>,
) {
  const itemsByGroup = new Map<string, WorkspaceTab[]>();
  for (const item of store.items) {
    if (!isWorkspaceTab(item)) continue;
    const items = itemsByGroup.get(item.groupId);
    if (items) items.push(item);
    else itemsByGroup.set(item.groupId, [item]);
  }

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
  return roots;
}
