import type { Virtualizer } from '@tanstack/react-virtual';
import { actionBound, computed, type IObservableValue, reaction } from 'mobx';
import type { ReactNode } from 'react';
import { createRef } from 'yummies/mobx';
import type {
  ReviewDiscussion,
  ReviewFileChange,
} from '@/shared/api/forge/review-contracts';
import { ReviewFileTreeState } from '@/shared/lib/diff/review-session/tree';
import {
  buildChangesTree,
  buildGroupedChangesTree,
  type ChangesTreeFolder,
  type ChangesTreeNode,
} from '@/shared/lib/file-tree/build-changes-tree';
import type { ChangeFileCategory } from '@/shared/lib/file-tree/change-file-category';
import { estimateChangesFileTreeWidth } from '@/shared/lib/file-tree/changes-file-tree-width';
import { buildChangeFileKeysWithDiscussions } from '@/shared/lib/gitlab/discussions/diff-discussions';
import { t } from '@/shared/lib/i18n';
import { VM } from '@/shared/lib/view-models/vm';
import { changesTreeGrouping } from './grouping-preference';
import { mountChangesScrollbar } from './scrollbar';

const matchesSearchPattern = (path: string, query: string) => {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) {
    return true;
  }

  const normalizedPath = path.toLowerCase();

  if (trimmed.includes('*')) {
    const pattern = trimmed
      .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*');
    return new RegExp(`(^|/)${pattern}$`).test(normalizedPath);
  }

  return normalizedPath.includes(trimmed);
};

const filterTreeNodes = (
  nodes: ChangesTreeNode[],
  query: string,
): ChangesTreeNode[] => {
  const trimmed = query.trim();
  if (!trimmed) {
    return nodes;
  }

  const filtered: ChangesTreeNode[] = [];

  for (const node of nodes) {
    if (node.type === 'file') {
      if (matchesSearchPattern(node.path, trimmed)) {
        filtered.push(node);
      }
      continue;
    }

    const children = filterTreeNodes(node.children, trimmed);
    if (
      children.length > 0 ||
      (!node.category && matchesSearchPattern(node.path, trimmed))
    ) {
      filtered.push({
        ...node,
        children,
      });
    }
  }

  return filtered;
};

const getFolderKey = (
  node: ChangesTreeFolder,
  category?: ChangeFileCategory,
) =>
  node.category
    ? `category:${node.category}`
    : `folder:${category ?? ''}:${node.path}`;

const findFolderPathsToFile = (
  nodes: ChangesTreeNode[],
  fileId: string,
  ancestors: string[] = [],
  category?: ChangeFileCategory,
): string[] | null => {
  for (const node of nodes) {
    if (node.type === 'file') {
      if (node.id === fileId) {
        return ancestors;
      }
      continue;
    }

    const found = findFolderPathsToFile(
      node.children,
      fileId,
      [...ancestors, getFolderKey(node, category)],
      node.category ?? category,
    );

    if (found) {
      return found;
    }
  }

  return null;
};

interface ChangesTreeRow {
  key: string;
  node: ChangesTreeNode;
  depth: number;
}

const flattenVisibleRows = (
  nodes: ChangesTreeNode[],
  collapsedPaths: ReadonlySet<string>,
  hiddenCategories: ReadonlySet<ChangeFileCategory> | undefined,
  depth = 0,
  rows: ChangesTreeRow[] = [],
  category?: ChangeFileCategory,
): ChangesTreeRow[] => {
  for (const node of nodes) {
    const key = node.type === 'folder' ? getFolderKey(node, category) : node.id;
    rows.push({
      key,
      node,
      depth,
    });
    if (
      node.type === 'folder' &&
      !collapsedPaths.has(key) &&
      !(node.category && hiddenCategories?.has(node.category))
    ) {
      flattenVisibleRows(
        node.children,
        collapsedPaths,
        hiddenCategories,
        depth + 1,
        rows,
        node.category ?? category,
      );
    }
  }
  return rows;
};

export class ChangesFileTreeVM extends VM<{
  changes: ReviewFileChange[];
  discussions: ReviewDiscussion[];
  activeFile: IObservableValue<string | null>;
  onSelectFile: (fileKey: string) => void;
  headerAction?: ReactNode;
  hiddenCategories?: ReadonlySet<ChangeFileCategory>;
  onToggleCategory: (category: ChangeFileCategory) => void;
  onNaturalWidthChange?: (width: number) => void;
  treeState?: ReviewFileTreeState;
}> {
  readonly nav = createRef<HTMLElement>();
  private readonly navRefs = new WeakMap<
    Virtualizer<HTMLElement, HTMLDivElement>,
    (element: HTMLElement | null) => void
  >();
  private stopScrolling?: () => void;
  private readonly localTreeState = new ReviewFileTreeState();

  private get treeState() {
    return this.payload.treeState ?? this.localTreeState;
  }

  get collapsedPaths() {
    return this.treeState.collapsedPaths;
  }

  get searchQuery() {
    return this.treeState.searchQuery;
  }

  @computed
  get grouped() {
    return changesTreeGrouping.get();
  }

  @computed
  get tree() {
    return (this.grouped ? buildGroupedChangesTree : buildChangesTree)(
      this.payload.changes,
    );
  }

  @computed
  get fileKeysWithDiscussions() {
    return buildChangeFileKeysWithDiscussions(
      this.payload.discussions,
      this.payload.changes,
    );
  }

  @computed
  get rows() {
    return flattenVisibleRows(
      filterTreeNodes(this.tree, this.searchQuery),
      this.collapsedPaths,
      this.payload.hiddenCategories,
    );
  }

  @computed get getItemKey() {
    const rows = this.rows;
    return (index: number) => rows[index].key;
  }

  getNavRef(virtualizer: Virtualizer<HTMLElement, HTMLDivElement>) {
    let ref = this.navRefs.get(virtualizer);
    if (!ref) {
      ref = (element) => {
        this.stopScrolling?.();
        this.stopScrolling = undefined;
        this.nav(element);
        if (!element) return;

        const scrollbar = mountChangesScrollbar(element);
        let frame = 0;
        const stop = reaction(
          () => [this.activeIndex, this.payload.activeFile.get()] as const,
          ([index]) => {
            cancelAnimationFrame(frame);
            if (index >= 0 && !this.treeState.restoringScroll) {
              // Wait for the virtualizer to receive the committed list.
              frame = requestAnimationFrame(() => {
                if (!this.treeState.restoringScroll)
                  virtualizer.scrollToIndex(index, { align: 'auto' });
              });
            }
          },
          { fireImmediately: true },
        );
        this.stopScrolling = () => {
          stop();
          cancelAnimationFrame(frame);
          scrollbar?.destroy();
        };
      };
      this.navRefs.set(virtualizer, ref);
    }
    return ref;
  }

  @computed
  get activeIndex() {
    const active = this.payload.activeFile.get();
    return this.rows.findIndex((row) => row.key === active);
  }

  willMount() {
    reaction(
      () => {
        const report = this.payload.onNaturalWidthChange;
        if (!report || !this.tree.length) return null;
        const width = estimateChangesFileTreeWidth(
          this.tree,
          t('review.searchEGVue'),
          this.fileKeysWithDiscussions,
          (category) => t(`review.fileGroup.${category}`),
        );
        return { report, width };
      },
      (size) => size?.report(size.width),
      { fireImmediately: true, signal: this.unmountSignal },
    );
    reaction(
      () => ({
        grouped: this.grouped,
        paths: this.payload.changes.map(
          ({ old_path, new_path }) => `${old_path}\0${new_path}`,
        ),
      }),
      (current, previous) => {
        const paths = new Set(current.paths);
        // An arriving page adds files without invalidating existing folders.
        if (
          current.grouped !== previous.grouped ||
          previous.paths.some((path) => !paths.has(path))
        ) {
          this.collapsedPaths.clear();
        }
      },
      { signal: this.unmountSignal },
    );
    reaction(
      () => [this.tree, this.payload.activeFile.get()] as const,
      ([tree, active]) => {
        if (active) {
          for (const path of findFolderPathsToFile(tree, active) ?? [])
            this.collapsedPaths.delete(path);
        }
      },
      { fireImmediately: true, signal: this.unmountSignal },
    );
  }

  @actionBound
  toggleFolder(key: string) {
    if (!this.collapsedPaths.delete(key)) this.collapsedPaths.add(key);
  }

  @actionBound
  search(query: string) {
    this.treeState.searchQuery = query;
  }
}
