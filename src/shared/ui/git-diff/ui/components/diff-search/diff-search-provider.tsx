import { withPropsViewModel } from 'mobx-view-model-react';
import { DiffSearchVM } from '../../../model/diff-search';
import { DiffSearchContext } from './diff-search-context';
import { DiffSearchFindBar } from './diff-search-find-bar';

export const DiffSearchProvider = withPropsViewModel(
  DiffSearchVM,
  ({ model }) => (
    <DiffSearchContext.Provider value={model}>
      {(model.isOpen || model.payload.inlineOnTouch) && (
        <DiffSearchFindBar model={model} />
      )}
      {model.payload.children}
    </DiffSearchContext.Provider>
  ),
  // React children can contain the whole diff. Compare their identity only.
  { vmConfig: { payloadComputed: false, comparePayload: 'shallow' } },
);
