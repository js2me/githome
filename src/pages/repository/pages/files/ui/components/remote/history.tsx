import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { FilesPageVM } from '../../../model/vm';
import { HistoryList } from './history/history-list';

export const History = () => {
  const model = useViewModel(FilesPageVM);
  const ops = model.operations;
  return (
    <div class="gh-dialog-body">
      <Show when={ops.mode === 'history' && ops.historyFilter}>
        {(filter) => <HistoryList initial={filter()} />}
      </Show>
    </div>
  );
};
