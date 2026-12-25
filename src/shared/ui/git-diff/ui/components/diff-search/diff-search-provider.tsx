import {
  ActiveViewModelProvider,
  useCreateViewModel,
} from 'mobx-view-model-solid';
import { createSignal, onCleanup } from 'solid-js';
import { DiffSearchVM } from '../../../model/diff-search';
import { DiffSearchContext } from './diff-search-context';
import { DiffSearchFindBar } from './diff-search-find-bar';
export const DiffSearchProvider = (props: DiffSearchVM['payload']) => {
  const media =
    typeof window !== 'undefined'
      ? window.matchMedia('(max-width: 850px), (any-pointer: coarse)')
      : undefined;
  const [touch, setTouch] = createSignal(media?.matches);
  const update = () => setTouch(media?.matches);
  media?.addEventListener('change', update);
  onCleanup(() => media?.removeEventListener('change', update));
  const model = useCreateViewModel(DiffSearchVM, () => ({
    inlineOnTouch: props.inlineOnTouch,
    children: null,
  }));

  return (
    <DiffSearchContext.Provider value={model}>
      {(model.isOpen ||
        model.hasQuery ||
        (model.payload.inlineOnTouch && touch())) && (
        <ActiveViewModelProvider value={model}>
          <DiffSearchFindBar />
        </ActiveViewModelProvider>
      )}
      {props.children}
    </DiffSearchContext.Provider>
  );
};
