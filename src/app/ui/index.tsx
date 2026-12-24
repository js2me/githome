import { ViewModelsProvider } from 'mobx-view-model-solid';
import type { AppWorkspace } from '../model/app-workspace';
import { HistoryGestureIndicator } from './components/history-gesture-indicator';
import { Routing } from './components/routing';
export function App(_props: { globals: AppWorkspace }) {
  return (
    <ViewModelsProvider value={_props.globals.stores.viewModels}>
      <Routing globals={_props.globals} />
      <HistoryGestureIndicator model={_props.globals.historyGesture} />
    </ViewModelsProvider>
  );
}
