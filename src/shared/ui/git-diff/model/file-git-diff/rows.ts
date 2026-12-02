import { defaultRangeExtractor, type Range } from '@tanstack/react-virtual';
import {
  actionBound,
  compareShallow,
  computed,
  observable,
  reaction,
} from 'mobx';
import {
  buildDiffVirtualRows,
  type VirtualDiffRow,
} from '@/shared/lib/diff/build-diff-virtual-rows';
import {
  getOrderedCommentableLineKeys,
  getSelectionEndKey,
  getSelectionLineRangeLabel,
} from '@/shared/lib/diff/diff-line-selection';
import type { InlineDiffThread } from '@/shared/lib/gitlab/discussions/diff-discussions';
import type { FileGitDiff } from '.';

export const indexDiffRows = (rows: readonly VirtualDiffRow[]) => {
  const byId = new Map<string, number>();
  const formAfter = new Map<string, number>();
  let activeLine: string | null = null;
  for (const [index, row] of rows.entries()) {
    byId.set(row.id, index);
    if (row.type === 'line') {
      activeLine = row.lineKey;
      if (activeLine && !formAfter.has(activeLine)) {
        formAfter.set(activeLine, index);
      }
    } else if (
      row.type === 'thread' &&
      activeLine === row.lineKey &&
      activeLine
    ) {
      if (formAfter.get(activeLine) === index - 1)
        formAfter.set(activeLine, index);
    } else {
      activeLine = null;
    }
  }
  return { byId, formAfter };
};

export class FileGitDiffRows {
  private static readonly VIRTUALIZE_ROW_THRESHOLD = 80;

  constructor(private readonly file: FileGitDiff) {}

  private readonly threadExpansion = observable.map<string, boolean>();

  private readonly editors = observable.map<string, string>();

  @actionBound setEditor(rowId: string, editor: string, active: boolean) {
    const key = `${rowId}\0${editor}`;
    if (active) this.editors.set(key, rowId);
    else this.editors.delete(key);
  }

  get hasEditors() {
    return this.editors.size > 0;
  }

  @computed get pinnedIndices() {
    const result = new Set<number>();
    for (const rowId of this.editors.values()) {
      const index = this.indexOfRow(rowId);
      if (index >= 0) result.add(index);
    }
    if (this.commentForm) result.add(this.commentForm.index);
    return result;
  }

  @computed get extractVirtualRange() {
    const pinned = this.pinnedIndices;
    if (!pinned.size) return defaultRangeExtractor;
    return (range: Range) =>
      [...new Set([...defaultRangeExtractor(range), ...pinned])].sort(
        (a, b) => a - b,
      );
  }

  isThreadExpanded = (thread: InlineDiffThread) =>
    this.threadExpansion.get(thread.discussionId) ?? !thread.resolved;

  @actionBound toggleThread(thread: InlineDiffThread) {
    if (!this.threadExpansion.delete(thread.discussionId)) {
      this.threadExpansion.set(thread.discussionId, thread.resolved);
    }
  }

  private stopWatchingThreads?: () => void;

  watchResolvedThreads() {
    this.stopWatchingThreads ??= reaction(
      () => {
        const statuses = new Map<string, boolean>();
        for (const threads of this.file.meta.threadIndex.values())
          for (const thread of threads)
            statuses.set(thread.discussionId, thread.resolved);
        return statuses;
      },
      (statuses, previous) => {
        for (const id of this.threadExpansion.keys()) {
          if (statuses.get(id) !== previous?.get(id))
            this.threadExpansion.delete(id);
        }
      },
    );
  }

  dispose() {
    this.stopWatchingThreads?.();
  }

  private get expandConfig() {
    const { expand, meta } = this.file;

    if (!meta.canExpand) {
      return undefined;
    }

    return {
      gaps: expand.expandGaps,
      expandState: expand.expandState,
      contextLinesByGapId: expand.contextLinesByGapId,
      loadingGapId: expand.loadingGapId,
    };
  }

  @computed
  get virtualized() {
    return (
      this.baseVirtualRows.length > FileGitDiffRows.VIRTUALIZE_ROW_THRESHOLD
    );
  }

  @computed
  get baseVirtualRows() {
    const { content, meta } = this.file;

    if (!content.parsed) {
      return [];
    }

    return buildDiffVirtualRows({
      change: meta.change,
      parsed: content.parsed,
      threadIndex: meta.threadIndex,
      expand: this.expandConfig,
    });
  }

  @computed
  get orderedLineKeys() {
    return getOrderedCommentableLineKeys(this.baseVirtualRows);
  }

  @computed
  get commentFormLineKey() {
    const { selection } = this.file;

    if (!selection.lineSelection) {
      return null;
    }

    return getSelectionEndKey(selection.lineSelection, this.orderedLineKeys);
  }

  @computed
  private get indexes() {
    return indexDiffRows(this.baseVirtualRows);
  }

  indexOfRow(rowId: string) {
    if (rowId.startsWith('comment-form:')) {
      return (
        this.indexes.formAfter.get(rowId.slice('comment-form:'.length)) ?? -1
      );
    }
    return this.indexes.byId.get(rowId) ?? -1;
  }

  @computed get commentForm() {
    const lineKey = this.commentFormLineKey;
    if (!lineKey) return undefined;
    const index = this.indexes.formAfter.get(lineKey);
    if (index === undefined) return undefined;
    return { index, id: `comment-form:${lineKey}`, lineKey };
  }

  @computed({ equals: compareShallow })
  private get orderedRowIds() {
    return this.baseVirtualRows.map(({ id }) => id);
  }

  @computed get getItemKey() {
    const ids = this.orderedRowIds;
    return (index: number) => ids[index] ?? index;
  }

  @computed
  get selectionRangeLabel() {
    const { selection } = this.file;

    if (!selection.lineSelection) {
      return null;
    }

    return getSelectionLineRangeLabel(
      selection.lineSelection,
      this.baseVirtualRows,
      this.orderedLineKeys,
    );
  }

  @computed
  get searchLines() {
    return this.baseVirtualRows
      .filter((row) => row.type === 'line')
      .map((row) => ({
        rowId: row.id,
        text: row.line.text,
      }));
  }
}
