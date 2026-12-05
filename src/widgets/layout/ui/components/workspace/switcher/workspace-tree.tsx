import { observer } from 'mobx-react-lite';
import type { WorkspacePickerVM } from '../../../../model/workspace/workspace-picker';
import { WorkspaceTreeBranch } from './workspace-tree-branch';
import './workspace-tree.css';

export const WorkspaceTree = observer(
  ({ model, onClose }: { model: WorkspacePickerVM; onClose: () => void }) => {
    return (
      <ul className="workspace-tree m-0 flex list-none flex-col gap-1 p-0">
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
