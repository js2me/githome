import { configure } from 'mobx';
import { queryClient } from 'mobx-tanstack-query/preset';
import { enableObservableTracking } from 'mobx-view-model-solid';

queryClient.setDefaultOptions({
  queries: {
    refetchOnWindowFocus: false,
  },
});

configure({ enforceActions: 'never' });

enableObservableTracking();
