import { configure } from '@xmob/core';
import { enableObservableTracking } from '@xmob/solid';
import { queryClient } from 'mobx-tanstack-query/preset';

queryClient.setDefaultOptions({
  queries: {
    refetchOnWindowFocus: false,
  },
});

configure({ enforceActions: 'never' });

enableObservableTracking();
