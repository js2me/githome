import { withPropsViewModel } from 'mobx-view-model-react';
import { DiffSearchVM } from '../../../model/diff-search';
import { DiffSearchContext } from './diff-search-context';
import { DiffSearchFindBar } from './diff-search-find-bar';

export const DiffSearchProvider = withPropsViewModel(
  DiffSearchVM,
  ({ model }) => (
    <DiffSearchContext.Provider value={model}>
      {(model.isOpen || model.payload.inlineOnTouch) && (
        <DiffSearchFindBar
          open={model.isOpen || Boolean(model.query)}
          inlineOnTouch={model.payload.inlineOnTouch}
          query={model.query}
          activeIndex={model.activeIndex}
          matchCount={model.matchCount}
          isSearching={model.isSearching}
          inputRef={model.inputRef}
          onQueryChange={model.setQuery}
          onNext={model.onNext}
          onPrevious={model.onPrevious}
        />
      )}
      {model.payload.children}
    </DiffSearchContext.Provider>
  ),
  // React children can contain the whole diff. Compare their identity only.
  { vmConfig: { payloadComputed: false, comparePayload: 'shallow' } },
);
