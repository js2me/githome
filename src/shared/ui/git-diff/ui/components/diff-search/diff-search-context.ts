import {
  createContext,
  createRenderEffect,
  createSignal,
  onCleanup,
  useContext,
} from 'solid-js';
import type { DiffSearchVM } from '../../../model/diff-search';
import { EMPTY_ROW_HIGHLIGHT } from '../../../model/search-highlights';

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
) => {
  const store = useContext(DiffSearchContext)?.highlights;
  const [state, setState] = createSignal(EMPTY_ROW_HIGHLIGHT);
  const subscribe = (id: string | undefined) => {
    if (!id || !store) {
      setState(EMPTY_ROW_HIGHLIGHT);
      return;
    }
    const update = () => setState(store.getRowState(id));
    update();
    onCleanup(store.subscriptionFor(id)(update));
  };
  // Header IDs can change on a rename, individual line IDs are immutable.
  if (typeof row === 'function') createRenderEffect(() => subscribe(row()));
  else subscribe(row);
  return state;
};

/** @deprecated Use useDiffSearchRegistrationOptional */
export const useDiffSearchOptional = () => useContext(DiffSearchContext);
