import { ViewModelsProvider } from 'mobx-view-model-solid';
import type { AppWorkspace } from '../model/app-workspace';
import { HistoryGestureIndicator } from './components/history-gesture-indicator';
import { Routing } from './components/routing';
export function App(props: { globals: AppWorkspace }) {
  return (
    <ViewModelsProvider value={props.globals.stores.viewModels}>
      <Routing globals={props.globals} />
      <HistoryGestureIndicator model={props.globals.historyGesture} />
    </ViewModelsProvider>
  );
}
