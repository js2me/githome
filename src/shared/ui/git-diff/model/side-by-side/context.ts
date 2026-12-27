import { actionBound, computed, observableRef, runInAction } from '@xmob/core';
import {
  type DiffExpandMode,
  type DiffExpandState,
  getEndExpandStateKey,
  getNextExpandReveal,
  getNextExpandRevealFromEnd,
  getRevealedFromEnd,
  getRevealedFromStart,
} from '@/shared/lib/diff/expand-diff-context';
import type { ParsedFileDiff } from '@/shared/lib/diff/parse-unified-diff';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { DiffFileContentLoader } from '@/shared/lib/syntax-highlight/types';
import {
  type DiffFileSource,
  getSplitContextGaps,
  getSplitContextRows,
  type SplitContextContents,
  type SplitContextGap,
} from './context-gaps';

const splitFileLines = (text: string) =>
  text ? text.replace(/\n$/, '').split('\n') : [];

export class SplitDiffContext {
  @observableRef accessor state: DiffExpandState = {};
  @observableRef accessor loadingGapId: string | undefined;
  @observableRef private accessor contents: SplitContextContents | undefined;
  @observableRef private accessor failure:
    | { id: string; error: Error }
    | undefined;
  private request?: AbortController;

  constructor(
    private readonly getParsed: () => ParsedFileDiff | null,
    private readonly getSource: () => DiffFileSource | undefined,
    private readonly getLoader: () => DiffFileContentLoader | undefined,
  ) {}

  get error() {
    const failure = this.failure;
    return failure && { id: failure.id, message: failure.error.message };
  }

  fileLines(side: 'old' | 'new') {
    return side === 'old' ? this.contents?.oldLines : this.contents?.newLines;
  }

  @computed get gaps(): ReadonlyMap<string, SplitContextGap> {
    const source = this.getSource();
    const parsed = this.getParsed();
    if (
      !source?.baseRef ||
      !source.headRef ||
      source.change.new_file ||
      source.change.deleted_file ||
      !this.getLoader() ||
      !parsed
    ) {
      return new Map();
    }
    return getSplitContextGaps(
      parsed.hunks,
      this.contents?.oldLines.length,
      this.contents?.newLines.length,
    );
  }

  @computed get sections() {
    return new Map(
      [...this.gaps].map(([id, gap]) => {
        const count = gap.hiddenCount ?? 0;
        const start = Math.min(count, getRevealedFromStart(gap, this.state));
        const end = Math.max(
          start,
          count - getRevealedFromEnd(gap, this.state),
        );
        const contents = this.contents;
        return [
          id,
          {
            gap,
            startRows: contents
              ? getSplitContextRows(gap, contents, 0, start)
              : [],
            endRows: contents
              ? getSplitContextRows(gap, contents, end, count)
              : [],
            collapsed: gap.hiddenCount === null || start < end,
          },
        ] as const;
      }),
    );
  }

  @actionBound reset() {
    this.request?.abort();
    this.request = undefined;
    this.state = {};
    this.contents = undefined;
    this.loadingGapId = undefined;
    this.failure = undefined;
  }

  @actionBound async expand(requested: { id: string }, mode: DiffExpandMode) {
    const { id } = requested;
    if (this.loadingGapId || !this.gaps.has(id)) return;
    this.failure = undefined;
    if (this.contents) {
      this.reveal(id, mode);
      return;
    }

    const source = this.getSource();
    const load = this.getLoader();
    if (!source?.baseRef || !source.headRef || !load) return;
    this.request = new AbortController();
    const { signal } = this.request;
    this.loadingGapId = id;
    try {
      const [oldText, newText] = await Promise.all([
        load(source.change.old_path, source.baseRef, true),
        load(source.change.new_path, source.headRef, true),
      ]);
      if (signal.aborted) return;
      runInAction(() => {
        this.contents = {
          oldLines: splitFileLines(oldText),
          newLines: splitFileLines(newText),
        };
        this.reveal(id, mode);
      });
    } catch (error) {
      if (signal.aborted) return;
      runInAction(() => {
        this.failure = {
          id,
          error:
            error instanceof Error
              ? error
              : new LocalizedError('diff.couldNotLoadDiff2'),
        };
      });
    } finally {
      if (!signal.aborted) {
        runInAction(() => {
          this.loadingGapId = undefined;
        });
      }
    }
  }

  private reveal(id: string, mode: DiffExpandMode) {
    const gap = this.gaps.get(id);
    if (!gap) return;
    const endKey = getEndExpandStateKey(id);
    const state = { ...this.state };
    const reveal =
      mode === 'all'
        ? 'all'
        : mode === 'chunk-up'
          ? getNextExpandRevealFromEnd(gap, state)
          : getNextExpandReveal(gap, state);
    if (reveal === 'all') {
      state[id] = 'all';
      delete state[endKey];
    } else {
      state[mode === 'chunk-up' ? endKey : id] = reveal;
    }
    this.state = state;
  }
}
