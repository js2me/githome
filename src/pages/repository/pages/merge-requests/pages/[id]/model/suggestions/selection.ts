import { actionBound, computed, observableRef } from '@xmob/core';
import {
  canApplySuggestion,
  hasSuggestionOverlap,
  type SuggestedChange,
} from '@/shared/api/gitlab/endpoints/merge-requests/suggestions/list';
import type { SuggestionSnapshot } from './suggestions';

export class SuggestionSelection {
  @observableRef accessor selected = new Set<number>();
  readonly rows: readonly SuggestedChange[];
  readonly available: ReadonlySet<number>;

  constructor(
    readonly snapshot: SuggestionSnapshot,
    noteId?: number | null,
  ) {
    // Keep the note which opened the dialog visible even on a phone. When the
    // author offered alternatives on one note, do not choose one for them.
    const { items, request } = snapshot;
    const focused = items.filter((item) => item.noteId === noteId);
    this.rows = [...focused, ...items.filter((item) => item.noteId !== noteId)];
    this.available = new Set(
      this.rows
        .filter((item) => canApplySuggestion(item, request))
        .map((item) => item.id),
    );
    if (focused.length === 1 && this.available.has(focused[0].id))
      this.selected = new Set([focused[0].id]);
  }

  @computed get changes() {
    return this.rows.filter((item) => this.selected.has(item.id));
  }

  @computed get overlap() {
    return hasSuggestionOverlap(this.changes);
  }

  @actionBound toggle(item: SuggestedChange, enabled: boolean) {
    if (!this.available.has(item.id)) return;
    const selected = new Set(this.selected);
    if (enabled) selected.add(item.id);
    else selected.delete(item.id);
    this.selected = selected;
  }
}
