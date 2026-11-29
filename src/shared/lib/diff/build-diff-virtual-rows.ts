import type { GitLabMergeRequestChangeDC } from '@/shared/api/gitlab';
import type {
  DiffExpandGap,
  DiffExpandState,
} from '@/shared/lib/diff/expand-diff-context';
import {
  getEndExpandStateKey,
  shouldEmbedHunkHeaderInExpandBar,
  shouldShowGapExpandBar,
} from '@/shared/lib/diff/expand-diff-context';
import {
  type DiffDisplayLine,
  groupDiffLinesForWordDiff,
  type ParsedFileDiff,
} from '@/shared/lib/diff/parse-unified-diff';
import {
  collectThreadsForLine,
  getLineKeyFromDiffLine,
  getOrphanThreadsForChange,
  type InlineDiffThread,
} from '@/shared/lib/gitlab/discussions/diff-discussions';

export const DIFF_LINE_HEIGHT = 20;
export const DIFF_HUNK_HEIGHT = 34;
export const DIFF_EXPAND_ROW_HEIGHT = 28;
export const DIFF_COLLAPSED_HUNK_ROW_HEIGHT = 44;
export const DIFF_THREAD_BASE_HEIGHT = 56;
export const DIFF_THREAD_NOTE_HEIGHT = 48;
export const DIFF_COMMENT_FORM_HEIGHT = 200;
export const DIFF_VIRTUALIZE_THRESHOLD = 60;

export type VirtualDiffRow =
  | {
      type: 'expand';
      id: string;
      gap: DiffExpandGap;
      expandState: DiffExpandState;
      isLoading: boolean;
      hunkHeader?: string;
      estimatedHeight: number;
    }
  | {
      type: 'hunk';
      id: string;
      header: string;
      estimatedHeight: number;
    }
  | {
      type: 'line';
      id: string;
      lineKey: string | null;
      line: DiffDisplayLine;
      pairedLine: DiffDisplayLine | null;
      prefix: '+' | '-' | ' ';
      threadsCount: number;
      threads: InlineDiffThread[];
      estimatedHeight: number;
    }
  | {
      type: 'thread';
      id: string;
      lineKey: string;
      thread: InlineDiffThread;
      estimatedHeight: number;
    }
  | {
      type: 'comment-form';
      id: string;
      lineKey: string;
      estimatedHeight: number;
    };

export interface DiffExpandRenderContext {
  gaps: DiffExpandGap[];
  expandState: DiffExpandState;
  contextLinesByGapId: Record<string, DiffDisplayLine[]>;
  loadingGapId: string | null;
}

const getLinePrefix = (line: DiffDisplayLine): '+' | '-' | ' ' => {
  if (line.type === 'add') {
    return '+';
  }

  if (line.type === 'delete') {
    return '-';
  }

  return ' ';
};

const buildPairMap = (lines: DiffDisplayLine[]) => {
  const pairMap = new Map<DiffDisplayLine, DiffDisplayLine>();

  for (const pair of groupDiffLinesForWordDiff(lines)) {
    if (pair.deleteLine && pair.addLine) {
      pairMap.set(pair.deleteLine, pair.addLine);
      pairMap.set(pair.addLine, pair.deleteLine);
    }
  }

  return pairMap;
};

const estimateThreadHeight = (thread: InlineDiffThread) =>
  DIFF_THREAD_BASE_HEIGHT + thread.notes.length * DIFF_THREAD_NOTE_HEIGHT;

const pushLineWithThreads = ({
  rows,
  change,
  line,
  pairedLine,
  lineKey,
  threads,

  id,
  hunkIndex,
  lineIndex,
  idPrefix,
  placedDiscussionIds,
}: {
  rows: VirtualDiffRow[];
  change: GitLabMergeRequestChangeDC;
  line: DiffDisplayLine;
  pairedLine: DiffDisplayLine | null;
  lineKey: string | null;
  threads: InlineDiffThread[];

  id?: string;
  hunkIndex?: number;
  lineIndex: number;
  idPrefix?: string;
  placedDiscussionIds: Set<string>;
}) => {
  rows.push({
    type: 'line',
    id:
      id ??
      `${idPrefix ?? `line:${change.new_path}:${hunkIndex}`}:line:${hunkIndex}:${lineIndex}`,
    lineKey,
    line,
    pairedLine,
    prefix: getLinePrefix(line),
    threadsCount: threads.length,
    threads,
    estimatedHeight: DIFF_LINE_HEIGHT,
  });

  for (const thread of threads) {
    if (placedDiscussionIds.has(thread.discussionId)) {
      continue;
    }

    placedDiscussionIds.add(thread.discussionId);
    rows.push({
      type: 'thread',
      id: `thread:${thread.discussionId}`,
      lineKey: lineKey ?? '',
      thread,
      estimatedHeight: thread.resolved ? 0 : estimateThreadHeight(thread),
    });
  }
};

const pushContextLines = ({
  rows,
  change,
  hunkIndex,
  lines,
  threadIndex,

  idPrefix,
  placedDiscussionIds,
}: {
  rows: VirtualDiffRow[];
  change: GitLabMergeRequestChangeDC;
  hunkIndex: number;
  lines: DiffDisplayLine[];
  threadIndex: Map<string, InlineDiffThread[]>;

  idPrefix: string;
  placedDiscussionIds: Set<string>;
}) => {
  const pairMap = buildPairMap(lines);

  for (const [lineIndex, line] of lines.entries()) {
    const lineKey = getLineKeyFromDiffLine(
      change.old_path,
      change.new_path,
      line,
    );
    const pairedLine = pairMap.get(line) ?? null;
    const threads = collectThreadsForLine(
      change.old_path,
      change.new_path,
      line,
      threadIndex,
    );

    pushLineWithThreads({
      rows,
      change,
      line,
      pairedLine,
      lineKey,
      threads,

      id: `${idPrefix}:line:${hunkIndex}:${lineIndex}`,
      hunkIndex,
      lineIndex,
      idPrefix,
      placedDiscussionIds,
    });
  }
};

const pushExpandGap = ({
  rows,
  gap,
  expand,
  hunkHeader,
}: {
  rows: VirtualDiffRow[];
  gap: DiffExpandGap;
  expand: DiffExpandRenderContext;
  hunkHeader?: string;
}) => {
  if (
    !shouldShowGapExpandBar(gap, expand.expandState, expand.contextLinesByGapId)
  ) {
    return;
  }

  const isCollapsedHunk = Boolean(hunkHeader);

  rows.push({
    type: 'expand',
    id: `expand:${gap.id}`,
    gap,
    expandState: expand.expandState,
    isLoading: expand.loadingGapId === gap.id,
    hunkHeader,
    estimatedHeight: isCollapsedHunk
      ? DIFF_COLLAPSED_HUNK_ROW_HEIGHT
      : DIFF_EXPAND_ROW_HEIGHT,
  });
};

const pushDownExpandSection = ({
  rows,
  gap,
  expand,
  change,
  hunkIndex,
  threadIndex,

  idPrefix,
  placedDiscussionIds,
}: {
  rows: VirtualDiffRow[];
  gap: DiffExpandGap;
  expand: DiffExpandRenderContext;
  change: GitLabMergeRequestChangeDC;
  hunkIndex: number;
  threadIndex: Map<string, InlineDiffThread[]>;

  idPrefix: string;
  placedDiscussionIds: Set<string>;
}) => {
  const expandedLines = expand.contextLinesByGapId[gap.id] ?? [];

  if (expandedLines.length > 0) {
    pushContextLines({
      rows,
      change,
      hunkIndex,
      lines: expandedLines,
      threadIndex,

      idPrefix,
      placedDiscussionIds,
    });
  }

  pushExpandGap({ rows, gap, expand });

  const expandedEndLines =
    expand.contextLinesByGapId[getEndExpandStateKey(gap.id)] ?? [];

  if (expandedEndLines.length > 0) {
    pushContextLines({
      rows,
      change,
      hunkIndex,
      lines: expandedEndLines,
      threadIndex,

      idPrefix: `${idPrefix}:end`,
      placedDiscussionIds,
    });
  }
};

const pushHunkLines = ({
  rows,
  change,
  hunkIndex,
  hunk,
  threadIndex,

  placedDiscussionIds,
  skipHeader = false,
}: {
  rows: VirtualDiffRow[];
  change: GitLabMergeRequestChangeDC;
  hunkIndex: number;
  hunk: ParsedFileDiff['hunks'][number];
  threadIndex: Map<string, InlineDiffThread[]>;

  placedDiscussionIds: Set<string>;
  skipHeader?: boolean;
}) => {
  if (!skipHeader) {
    rows.push({
      type: 'hunk',
      id: `hunk:${change.new_path}:${hunkIndex}`,
      header: hunk.header,
      estimatedHeight: DIFF_HUNK_HEIGHT,
    });
  }

  const pairMap = buildPairMap(hunk.lines);

  for (const [lineIndex, line] of hunk.lines.entries()) {
    const lineKey = getLineKeyFromDiffLine(
      change.old_path,
      change.new_path,
      line,
    );
    const pairedLine = pairMap.get(line) ?? null;
    const threads = collectThreadsForLine(
      change.old_path,
      change.new_path,
      line,
      threadIndex,
    );

    pushLineWithThreads({
      rows,
      change,
      line,
      pairedLine,
      lineKey,
      threads,

      id: `line:${change.new_path}:${hunkIndex}:${lineIndex}`,
      hunkIndex,
      lineIndex,
      placedDiscussionIds,
    });
  }
};

const pushOrphanThreads = ({
  rows,
  threadIndex,
  placedDiscussionIds,
}: {
  rows: VirtualDiffRow[];
  threadIndex: Map<string, InlineDiffThread[]>;
  placedDiscussionIds: Set<string>;
}) => {
  for (const thread of getOrphanThreadsForChange(
    threadIndex,
    placedDiscussionIds,
  )) {
    placedDiscussionIds.add(thread.discussionId);
    rows.push({
      type: 'thread',
      id: `thread:${thread.discussionId}`,
      lineKey: '',
      thread,
      estimatedHeight: thread.resolved ? 0 : estimateThreadHeight(thread),
    });
  }
};

export const buildDiffVirtualRows = ({
  change,
  parsed,
  threadIndex,

  expand,
}: {
  change: GitLabMergeRequestChangeDC;
  parsed: ParsedFileDiff;
  threadIndex: Map<string, InlineDiffThread[]>;

  expand?: DiffExpandRenderContext;
}): VirtualDiffRow[] => {
  const rows: VirtualDiffRow[] = [];
  const placedDiscussionIds = new Set<string>();
  const gaps = new Map(expand?.gaps.map((gap) => [gap.id, gap]));

  for (const [hunkIndex, hunk] of parsed.hunks.entries()) {
    const gapId = hunkIndex === 0 ? 'top' : `between:${hunkIndex - 1}`;
    const gap = gaps.get(gapId);
    if (gap && expand) {
      const endKey = getEndExpandStateKey(gap.id);
      const context = {
        rows,
        change,
        hunkIndex: -1,
        threadIndex,

        placedDiscussionIds,
      };
      pushContextLines({
        ...context,
        lines: expand.contextLinesByGapId[gap.id] ?? [],
        idPrefix: `expanded:${gap.id}:${change.new_path}`,
      });
      pushExpandGap({
        rows,
        gap,
        expand,
        hunkHeader: shouldEmbedHunkHeaderInExpandBar(
          gap,
          expand.expandState,
          expand.contextLinesByGapId,
        )
          ? hunk.header
          : undefined,
      });
      pushContextLines({
        ...context,
        lines: expand.contextLinesByGapId[endKey] ?? [],
        idPrefix: `expanded:${endKey}:${change.new_path}`,
      });
    }

    pushHunkLines({
      rows,
      change,
      hunkIndex,
      hunk,
      threadIndex,

      // A collapsed gap displays its own hunk header.
      skipHeader: Boolean(gap),
      placedDiscussionIds,
    });
  }

  const bottomGap = gaps.get('bottom');
  if (expand && bottomGap) {
    pushDownExpandSection({
      rows,
      gap: bottomGap,
      expand,
      change,
      hunkIndex: parsed.hunks.length,
      threadIndex,

      idPrefix: `expanded:bottom:${change.new_path}`,
      placedDiscussionIds,
    });
  }

  pushOrphanThreads({ rows, threadIndex, placedDiscussionIds });

  return rows;
};

export const shouldVirtualizeDiff = (rows: VirtualDiffRow[]) =>
  rows.length >= DIFF_VIRTUALIZE_THRESHOLD;
