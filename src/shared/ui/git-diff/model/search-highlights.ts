import {
  areTextRangesEqual,
  type DiffSearchMatch,
  type TextRange,
} from '@/shared/lib/diff/diff-search';

export interface RowSearchHighlightState {
  ranges: TextRange[];
  activeRange: TextRange | null;
}

export const EMPTY_ROW_HIGHLIGHT: RowSearchHighlightState = {
  ranges: [],
  activeRange: null,
};

export class DiffSearchHighlightStore {
  // Keep a single reference for the common one-match case. Only mounted
  // rows need snapshots for useSyncExternalStore.
  private matches = new Map<string, DiffSearchMatch | DiffSearchMatch[]>();
  private active: DiffSearchMatch | null = null;
  private rowStates = new Map<string, RowSearchHighlightState>();
  private rowListeners = new Map<
    string,
    {
      listeners: Set<() => void>;
      subscribe: (listener: () => void) => () => void;
    }
  >();

  // Cache subscriptions only while mounted. React may abandon a render
  // without ever subscribing to the row.
  subscriptionFor(rowId: string) {
    const existing = this.rowListeners.get(rowId);
    if (existing) return existing.subscribe;
    const subscribe = (listener: () => void) => {
      let entry = this.rowListeners.get(rowId);
      if (!entry) {
        entry = { listeners: new Set(), subscribe };
        this.rowListeners.set(rowId, entry);
      }
      const { listeners } = entry;
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (!listeners.size) {
          this.rowListeners.delete(rowId);
          this.rowStates.delete(rowId);
        }
      };
    };
    return subscribe;
  }

  private snapshot(rowId: string): RowSearchHighlightState {
    const match = this.matches.get(rowId);
    if (!match) return EMPTY_ROW_HIGHLIGHT;
    const active = this.active;
    return {
      ranges: Array.isArray(match) ? match.map(toRange) : [toRange(match)],
      activeRange: active?.rowId === rowId ? toRange(active) : null,
    };
  }

  getRowState = (rowId: string): RowSearchHighlightState => {
    const cached = this.rowStates.get(rowId);
    if (cached) return cached;
    const state = this.snapshot(rowId);
    if (state !== EMPTY_ROW_HIGHLIGHT) this.rowStates.set(rowId, state);
    return state;
  };

  private notifyRow(rowId: string) {
    const listeners = this.rowListeners.get(rowId)?.listeners;
    if (!listeners) {
      return;
    }

    for (const listener of listeners) {
      listener();
    }
  }

  private setRowState(rowId: string, nextState: RowSearchHighlightState) {
    const previousState = this.rowStates.get(rowId) ?? EMPTY_ROW_HIGHLIGHT;
    const rangesChanged = !areTextRangesEqual(
      previousState.ranges,
      nextState.ranges,
    );
    const activeRangeChanged =
      previousState.activeRange?.start !== nextState.activeRange?.start ||
      previousState.activeRange?.end !== nextState.activeRange?.end;

    if (!rangesChanged && !activeRangeChanged) {
      return;
    }

    if (nextState.ranges.length === 0 && !nextState.activeRange) {
      this.rowStates.delete(rowId);
    } else {
      this.rowStates.set(rowId, nextState);
    }

    this.notifyRow(rowId);
  }

  replaceMatches(
    matches: DiffSearchMatch[],
    activeMatch: DiffSearchMatch | null,
  ) {
    this.matches.clear();
    this.active = activeMatch;
    for (const match of matches) {
      const previous = this.matches.get(match.rowId);
      if (!previous) this.matches.set(match.rowId, match);
      else if (Array.isArray(previous)) previous.push(match);
      else this.matches.set(match.rowId, [previous, match]);
    }

    for (const rowId of new Set([
      ...this.rowStates.keys(),
      ...this.rowListeners.keys(),
    ])) {
      this.setRowState(rowId, this.snapshot(rowId));
    }
  }

  updateActiveMatch(
    previous: DiffSearchMatch | null,
    next: DiffSearchMatch | null,
  ) {
    this.active = next;
    for (const rowId of new Set([previous?.rowId, next?.rowId])) {
      if (
        rowId !== undefined &&
        (this.rowStates.has(rowId) || this.rowListeners.has(rowId))
      ) {
        this.setRowState(rowId, this.snapshot(rowId));
      }
    }
  }

  clear() {
    this.replaceMatches([], null);
  }
}

const toRange = ({ start, end }: DiffSearchMatch): TextRange => ({
  start,
  end,
});
