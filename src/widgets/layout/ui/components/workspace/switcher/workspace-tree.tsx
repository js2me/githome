import { isPageTab } from '@/features/workspace-navigation/model/tabs/page-tab';
import { t } from '@/shared/lib/i18n';
import type { WorkspacePickerVM } from '../../../../model/workspace/workspace-picker';
import { WorkspaceItemRow } from './workspace-item-row';
import { WorkspaceTreeBranch } from './workspace-tree-branch';
import './workspace-tree.css';
export const WorkspaceTree = (_props: {
  model: WorkspacePickerVM;
  onClose: () => void;
}) => {
  const model = _props.model;
  return (
    <>
      {(() => {
        if (model.picker.isMobile && !model.matchingTabs.length) {
          return (
            <p class="py-6 text-center text-fg-muted text-sm" role="status">
              {t('palette.noResults')}
            </p>
          );
        }
        if (model.picker.isMobile && !model.picker.showProjects) {
          return (
            <ul
              class="workspace-tree workspace-tab-list"
              aria-label={t('workbench.openTabs')}
            >
              {model.matchingTabs.map(({ item, details }) => (
                <WorkspaceItemRow
                  item={item}
                  details={details}
                  model={model}
                  onClose={_props.onClose}
                />
              ))}
            </ul>
          );
        }
        return (
          <ul class="workspace-tree m-0 flex list-none flex-col gap-1 p-0">
            {model.treeItems.filter(isPageTab).map((item) => (
              <WorkspaceItemRow
                item={item}
                model={model}
                onClose={_props.onClose}
              />
            ))}
            {model.branches.map((branch) => (
              <WorkspaceTreeBranch
                branch={branch}
                model={model}
                onClose={_props.onClose}
              />
            ))}
          </ul>
        );
      })()}
    </>
  );
};
