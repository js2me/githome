import { observer } from 'mobx-react-lite';
import { isPageTab } from '@/features/workspace-navigation/model/tabs/page-tab';
import type { WorkspacePickerVM } from '../../../../model/workspace/workspace-picker';
import { WorkspaceItemRow } from './workspace-item-row';
import { WorkspaceTreeBranch } from './workspace-tree-branch';
import './workspace-tree.css';

export const WorkspaceTree = observer(
  ({ model, onClose }: { model: WorkspacePickerVM; onClose: () => void }) => {
    return (
      <ul className="workspace-tree m-0 flex list-none flex-col gap-1 p-0">
        {model.items.filter(isPageTab).map((item) => (
          <WorkspaceItemRow
            key={item.id}
            item={item}
            model={model}
            onClose={onClose}
          />
        ))}
        {model.branches.map((branch) => (
          <WorkspaceTreeBranch
            key={branch.id}
            branch={branch}
            model={model}
            onClose={onClose}
          />
        ))}
      </ul>
    );
  },
);
