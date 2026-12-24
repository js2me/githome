import { withViewModel } from 'mobx-view-model-solid';
import { WorkbenchPicker } from '@/shared/ui/workbench/ui/components/picker';
import { WorkspacePickerVM } from '../../../../model/workspace/workspace-picker';
import { WorkspaceTree } from './workspace-tree';
export const WorkspacePicker = withViewModel(WorkspacePickerVM, ({ model }) => {
  return (
    <WorkbenchPicker
      model={model.picker}
      count={model.items.length}
      renderTree={(onClose) => (
        <WorkspaceTree model={model} onClose={onClose} />
      )}
    />
  );
});
