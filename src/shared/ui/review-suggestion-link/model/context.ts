import { createContext } from 'solid-js';

// Only the MR that owns the discussion can provide a suggestion action.
// Standalone diffs and other providers can still render the same notes.
export const SuggestionActions =
  createContext<
    (
      noteId: number,
    ) => { count: number; applied: boolean; open: () => void } | undefined
  >();
