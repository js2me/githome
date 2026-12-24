import {
  createContext,
  createRenderEffect,
  createSignal,
  onCleanup,
  useContext,
} from 'solid-js';
import type { DiffSearchVM } from '../../../model/diff-search';
import { EMPTY_ROW_HIGHLIGHT } from '../../../model/search-highlights';
import { paintMatches } from './paint-matches';

export const DiffSearchContext = createContext<DiffSearchVM | null>(null);

export const useDiffSearchRegistration = () => {
  const context = useContext(DiffSearchContext);
  if (!context) {
    throw new Error(
      'useDiffSearchRegistration must be used within DiffSearchProvider',
    );
  }

  return context;
};

export const useDiffSearchRegistrationOptional = () =>
  useContext(DiffSearchContext);

export const useRowSearchHighlight = (
  row: string | undefined | (() => string | undefined),
  code?: HTMLElement,
) => {
  const store = useContext(DiffSearchContext)?.highlights;
  const [state, setState] = createSignal(EMPTY_ROW_HIGHLIGHT);
  const subscribe = (id: string | undefined) => {
    if (!id || !store) {
      setState(EMPTY_ROW_HIGHLIGHT);
      return;
    }
    let clear: (() => void) | undefined;
    const update = () => {
      clear?.();
      clear = undefined;
      const next = store.getRowState(id);
      // Keep the active mark as a scroll target. Other matching lines can
      // retain their token nodes as the query changes.
      if (
        code &&
        next.ranges.length &&
        !next.activeRange &&
        globalThis.CSS?.highlights &&
        typeof Highlight !== 'undefined' &&
        typeof StaticRange !== 'undefined'
      ) {
        setState(EMPTY_ROW_HIGHLIGHT);
        clear = paintMatches(code, next.ranges);
      } else setState(next);
    };
    update();
    const unsubscribe = store.subscriptionFor(id)(update);
    onCleanup(() => {
      unsubscribe();
      clear?.();
    });
  };
  // Header IDs can change on a rename, individual line IDs are immutable.
  if (typeof row === 'function') createRenderEffect(() => subscribe(row()));
  else subscribe(row);
  return state;
};

/** @deprecated Use useDiffSearchRegistrationOptional */
export const useDiffSearchOptional = () => useContext(DiffSearchContext);
