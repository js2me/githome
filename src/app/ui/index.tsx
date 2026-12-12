import { ViewModelsProvider } from 'mobx-view-model-react';
import type { AppWorkspace } from '../model/app-workspace';
import { HistoryGestureIndicator } from './components/history-gesture-indicator';
import { OfflineStatus } from './components/offline-status';
import { Routing } from './components/routing';

export function App({ globals }: { globals: AppWorkspace }) {
  return (
    <ViewModelsProvider value={globals.stores.viewModels}>
      <Routing globals={globals} />
      <OfflineStatus />
      <HistoryGestureIndicator model={globals.historyGesture} />
    </ViewModelsProvider>
  );
}
