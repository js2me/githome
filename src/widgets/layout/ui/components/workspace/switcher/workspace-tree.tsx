import { observer } from 'mobx-react-lite';
import { isPageTab } from '@/features/workspace-navigation/model/tabs/page-tab';
import { t } from '@/shared/lib/i18n';
import type { WorkspacePickerVM } from '../../../../model/workspace/workspace-picker';
import { WorkspaceItemRow } from './workspace-item-row';
import { WorkspaceTreeBranch } from './workspace-tree-branch';
import './workspace-tree.css';

export const WorkspaceTree = observer(
  ({ model, onClose }: { model: WorkspacePickerVM; onClose: () => void }) => {
    const { picker } = model;
    if (picker.isMobile && !model.matchingTabs.length) {
      return (
        <p className="py-6 text-center text-fg-muted text-sm" role="status">
          {t('palette.noResults')}
        </p>
      );
    }
    if (picker.isMobile && !picker.showProjects) {
      return (
        <ul
          className="workspace-tree workspace-tab-list"
          aria-label={t('workbench.openTabs')}
        >
          {model.matchingTabs.map(({ item, details }) => (
            <WorkspaceItemRow
              key={item.id}
              item={item}
              details={details}
              model={model}
              onClose={onClose}
            />
          ))}
        </ul>
      );
    }
    return (
      <ul className="workspace-tree m-0 flex list-none flex-col gap-1 p-0">
        {model.treeItems.filter(isPageTab).map((item) => (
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
