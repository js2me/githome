import type { GitLabMergeRequestChangeDC } from '@/shared/api/gitlab';
import { getDiffFileKey } from '@/shared/lib/diff/diff-search';
import { getChangePatchStats } from '@/shared/lib/diff/parse-unified-diff';
import { isImageChange } from '@/shared/lib/gitlab/diff/is-image-change';
import {
  type ChangeFileCategory,
  type ChangeFileGrouping,
  presetFileGrouping,
} from './change-file-category';

export type ChangeFileStatus = 'added' | 'deleted' | 'renamed' | 'modified';

export interface ChangesTreeFile {
  type: 'file';
  id: string;
  name: string;
  path: string;
  status: ChangeFileStatus;
  additions: number;
  deletions: number;
  change: GitLabMergeRequestChangeDC;
}

export interface ChangesTreeFolder {
  type: 'folder';
  name: string;
  path: string;
  children: ChangesTreeNode[];
  category?: ChangeFileCategory;
  fileCount?: number;
}

export type ChangesTreeNode = ChangesTreeFile | ChangesTreeFolder;

export const getChangeDisplayPath = (change: GitLabMergeRequestChangeDC) => {
  if (change.deleted_file) {
    return change.old_path;
  }

  return change.new_path;
};

export const getChangeCategory = (
  change: GitLabMergeRequestChangeDC,
  grouping = presetFileGrouping,
) => grouping.classify(getChangeDisplayPath(change), change.generated_file);

export const getChangeFileStatus = (
  change: GitLabMergeRequestChangeDC,
): ChangeFileStatus => {
  if (change.new_file) {
    return 'added';
  }

  if (change.deleted_file) {
    return 'deleted';
  }

  if (change.renamed_file) {
    return 'renamed';
  }

  return 'modified';
};

const statsByChange = new WeakMap<
  GitLabMergeRequestChangeDC,
  { additions: number; deletions: number }
>();

const getChangeDiffStats = (change: GitLabMergeRequestChangeDC) => {
  const cached = statsByChange.get(change);
  if (cached) return cached;

  const image = isImageChange(change);
  const parsed = !image && change.diff ? getChangePatchStats(change) : null;
  const stats = {
    additions: image
      ? 0
      : Math.max(change.added_lines ?? 0, parsed?.additions ?? 0),
    deletions: image
      ? 0
      : Math.max(change.removed_lines ?? 0, parsed?.deletions ?? 0),
  };
  statsByChange.set(change, stats);
  return stats;
};

const compressSingleChildFolders = (
  nodes: ChangesTreeNode[],
): ChangesTreeNode[] =>
  nodes.map((node) => {
    if (node.type === 'file') {
      return node;
    }

    const children = compressSingleChildFolders(node.children);

    if (children.length === 1 && children[0].type === 'folder') {
      const child = children[0];

      return {
        type: 'folder',
        name: `${node.name}/${child.name}`,
        path: child.path,
        children: child.children,
      };
    }

    return {
      ...node,
      children,
    };
  });

const sortTreeNodes = (nodes: ChangesTreeNode[]) => {
  nodes.sort((left, right) => {
    if (left.type !== right.type) {
      return left.type === 'folder' ? -1 : 1;
    }

    return left.name.localeCompare(right.name);
  });

  for (const node of nodes) {
    if (node.type === 'folder') {
      sortTreeNodes(node.children);
    }
  }
};

export const buildChangesTree = (
  changes: GitLabMergeRequestChangeDC[],
): ChangesTreeNode[] => {
  const root: ChangesTreeFolder = {
    type: 'folder',
    name: '',
    path: '',
    children: [],
  };

  const folders = new WeakMap<
    ChangesTreeFolder,
    Map<string, ChangesTreeFolder>
  >();
  for (const change of changes) {
    const filePath = getChangeDisplayPath(change);
    const segments = filePath.split('/');
    const fileName = segments.pop();

    if (!fileName) {
      continue;
    }

    let current = root;
    let folderPath = '';
    for (const [index, segment] of segments.entries()) {
      folderPath = index ? `${folderPath}/${segment}` : segment;
      let children = folders.get(current);
      if (!children) {
        children = new Map();
        folders.set(current, children);
      }
      let folder = children.get(segment);

      if (!folder) {
        folder = {
          type: 'folder',
          name: segment,
          path: folderPath,
          children: [],
        };
        current.children.push(folder);
        children.set(segment, folder);
      }

      current = folder;
    }

    const stats = getChangeDiffStats(change);

    current.children.push({
      type: 'file',
      id: getDiffFileKey(change.old_path, change.new_path),
      name: fileName,
      path: filePath,
      status: getChangeFileStatus(change),
      additions: stats.additions,
      deletions: stats.deletions,
      change,
    });
  }

  sortTreeNodes(root.children);
  return compressSingleChildFolders(root.children);
};

export const buildGroupedChangesTree = (
  changes: GitLabMergeRequestChangeDC[],
  grouping: ChangeFileGrouping = presetFileGrouping,
): ChangesTreeNode[] => {
  const groups = new Map<ChangeFileCategory, GitLabMergeRequestChangeDC[]>();

  for (const change of changes) {
    const category = getChangeCategory(change, grouping);
    const group = groups.get(category);
    if (group) group.push(change);
    else groups.set(category, [change]);
  }

  return grouping.order.flatMap((category): ChangesTreeFolder[] => {
    const changes = groups.get(category);
    if (!changes) return [];
    const children = buildChangesTree(changes);
    if (!children.length) return [];
    return [
      {
        type: 'folder',
        name: category,
        path: '',
        category,
        children,
        fileCount: changes.length,
      },
    ];
  });
};
