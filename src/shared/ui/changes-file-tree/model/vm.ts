import type { Virtualizer } from '@tanstack/solid-virtual';
import {
  actionBound,
  compareShallow,
  computed,
  type IObservableValue,
  reaction,
} from '@xmob/core';
import { createRef } from 'yummies/mobx';
import type {
  ReviewDiscussion,
  ReviewFileChange,
} from '@/shared/api/forge/review-contracts';
import { getReviewFileKey } from '@/shared/lib/diff/diff-search';
import { ReviewFileTreeState } from '@/shared/lib/diff/review-session/tree';
import {
  buildChangesTree,
  buildGroupedChangesTree,
  type ChangesTreeFolder,
  type ChangesTreeNode,
} from '@/shared/lib/file-tree/build-changes-tree';
import type { ChangeFileCategory } from '@/shared/lib/file-tree/change-file-category';
import { estimateChangesFileTreeWidth } from '@/shared/lib/file-tree/changes-file-tree-width';
import {
  getReviewFileGroupLabel,
  reviewFileGroups,
} from '@/shared/lib/file-tree/grouping/preferences';
import {
  createReviewDiscussionIndex,
  type ReviewDiscussionIndex,
} from '@/shared/lib/gitlab/discussions/diff-discussions';
import { t } from '@/shared/lib/i18n';
import { VM } from '@/shared/lib/view-models/vm';
import { changesTreeGrouping } from './grouping-preference';
import { mountChangesScrollbar } from './scrollbar';

const compileSearch = (query: string) => {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed.includes('*')) return (path: string) => path.includes(trimmed);
  const pattern = trimmed
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*');
  const regex = new RegExp(`(^|/)${pattern}$`);
  return (path: string) => regex.test(path);
};

const indexPaths = (
  nodes: ChangesTreeNode[],
  paths: Map<ChangesTreeNode, string>,
) => {
  for (const node of nodes) {
    if (node.type === 'folder') {
      indexPaths(node.children, paths);
      if (node.category) continue;
    }
    paths.set(node, node.path.toLowerCase());
  }
};

const filterTreeNodes = (
  nodes: ChangesTreeNode[],
  matches: Set<ChangesTreeNode>,
): ChangesTreeNode[] => {
  const filtered: ChangesTreeNode[] = [];

  for (const node of nodes) {
    if (node.type === 'file') {
      if (matches.has(node)) {
        filtered.push(node);
      }
      continue;
    }

    const children = filterTreeNodes(node.children, matches);
    if (children.length > 0 || (!node.category && matches.has(node))) {
      filtered.push(children === node.children ? node : { ...node, children });
    }
  }

  return filtered.length === nodes.length &&
    filtered.every((node, i) => node === nodes[i])
    ? nodes
    : filtered;
};

const getFolderKey = (
  node: ChangesTreeFolder,
  category?: ChangeFileCategory,
) =>
  node.category
    ? `category:${node.category}`
    : `folder:${category ?? ''}:${node.path}`;

const indexParents = (
  nodes: ChangesTreeNode[],
  parents: Map<string, string | undefined>,
  parent?: string,
  category?: ChangeFileCategory,
) => {
  for (const node of nodes) {
    const key = node.type === 'folder' ? getFolderKey(node, category) : node.id;
    if (!parents.has(key)) parents.set(key, parent);
    if (node.type === 'folder')
      indexParents(node.children, parents, key, node.category ?? category);
  }
};

interface ChangesTreeRow {
  key: string;
  node: ChangesTreeNode;
  // Each level records whether another sibling follows at that depth.
  guides: readonly boolean[];
}

const flattenVisibleRows = (
  nodes: ChangesTreeNode[],
  collapsedPaths: ReadonlySet<string>,
  hiddenCategories: ReadonlySet<ChangeFileCategory> | undefined,
  rows: ChangesTreeRow[],
  indices: Map<string, number>,
  parentGuides?: readonly boolean[],
  category?: ChangeFileCategory,
): ChangesTreeRow[] => {
  for (const node of nodes) {
    const key = node.type === 'folder' ? getFolderKey(node, category) : node.id;
    if (!indices.has(key)) indices.set(key, rows.length);
    const guides =
      parentGuides !== undefined
        ? [...parentGuides, node !== nodes.at(-1)]
        : [];
    rows.push({
      key,
      node,
      guides,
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
        rows,
        indices,
        guides,
        node.category ?? category,
      );
    }
  }
  return rows;
};

export interface ChangesFileTreePayload {
  changes: ReviewFileChange[];
  hideCount?: boolean;
  discussions?: ReviewDiscussion[];
  discussionIndex?: ReviewDiscussionIndex;
  activeFile: IObservableValue<string | null>;
  onSelectFile: (fileKey: string) => void;
  hiddenCategories?: ReadonlySet<ChangeFileCategory>;
  onToggleCategory: (category: ChangeFileCategory) => void;
  naturalWidthLimit?: number;
  onNaturalWidthChange?: (width: number) => void;
  treeState?: ReviewFileTreeState;
}

export class ChangesFileTreeVM extends VM<ChangesFileTreePayload> {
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
    const { changes } = this.payload;
    return this.grouped
      ? buildGroupedChangesTree(changes, reviewFileGroups.grouping)
      : buildChangesTree(changes);
  }

  @computed
  private get discussionIndex() {
    return (
      this.payload.discussionIndex ??
      createReviewDiscussionIndex(this.payload.discussions ?? [])
    );
  }

  @computed({ equals: compareShallow })
  get fileKeysWithDiscussions() {
    const index = this.discussionIndex;
    const keys = new Set<string>();
    for (const change of this.payload.changes) {
      if (index.hasChange(change)) keys.add(getReviewFileKey(change));
    }
    return keys;
  }

  @computed private get searchPaths() {
    const paths = new Map<ChangesTreeNode, string>();
    indexPaths(this.tree, paths);
    return paths;
  }

  // Keep the virtualizer's rows and indices when typing narrows the query
  // without changing the matching nodes.
  @computed({ equals: compareShallow })
  private get matchingNodes() {
    if (!this.searchQuery.trim()) return null;
    const matches = compileSearch(this.searchQuery);
    const nodes: ChangesTreeNode[] = [];
    for (const [node, path] of this.searchPaths) {
      if (matches(path)) nodes.push(node);
    }
    return nodes;
  }

  @computed private get filteredTree() {
    const nodes = this.matchingNodes;
    return nodes ? filterTreeNodes(this.tree, new Set(nodes)) : this.tree;
  }

  @computed private get parents() {
    const parents = new Map<string, string | undefined>();
    indexParents(this.tree, parents);
    return parents;
  }

  @computed private get visible() {
    const rows: ChangesTreeRow[] = [];
    const indices = new Map<string, number>();
    flattenVisibleRows(
      this.filteredTree,
      this.collapsedPaths,
      this.payload.hiddenCategories,
      rows,
      indices,
    );
    return { rows, indices };
  }

  get rows() {
    return this.visible.rows;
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

        // OverlayScrollbars reads geometry. Keep native scrolling during
        // the initial render and attach the overlay once layout has settled.
        let scrollbar: ReturnType<typeof mountChangesScrollbar>;
        let attachFrame = requestAnimationFrame(() => {
          attachFrame = requestAnimationFrame(() => {
            scrollbar = mountChangesScrollbar(element);
          });
        });
        let frame = 0;
        const stop = reaction(
          // A refresh can replace the payload or move the active row without
          // changing the file we are following. Leave the user's scroll alone.
          () => (this.activeIndex >= 0 ? this.payload.activeFile.get() : null),
          (file) => {
            cancelAnimationFrame(frame);
            if (file !== null && !this.treeState.restoringScroll) {
              // Wait for the virtualizer to receive the committed list.
              frame = requestAnimationFrame(() => {
                const index = this.activeIndex;
                if (index >= 0 && !this.treeState.restoringScroll)
                  virtualizer.scrollToIndex(index, { align: 'auto' });
              });
            }
          },
          { fireImmediately: true },
        );
        this.stopScrolling = () => {
          stop();
          cancelAnimationFrame(frame);
          cancelAnimationFrame(attachFrame);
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
    return active === null ? -1 : (this.visible.indices.get(active) ?? -1);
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
          getReviewFileGroupLabel,
          undefined,
          this.payload.naturalWidthLimit,
        );
        return { report, width };
      },
      (size) => size?.report(size.width),
      {
        fireImmediately: true,
        signal: this.unmountSignal,
        equals: compareShallow,
      },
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
      () => {
        const parents = this.parents;
        const active = this.payload.activeFile.get();
        if (active === null) return [];
        const path = [active];
        for (let key = parents.get(active); key; key = parents.get(key))
          path.push(key);
        return path;
      },
      ([, ...folders]) => {
        for (const key of folders) this.collapsedPaths.delete(key);
      },
      {
        fireImmediately: true,
        equals: compareShallow,
        signal: this.unmountSignal,
      },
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
