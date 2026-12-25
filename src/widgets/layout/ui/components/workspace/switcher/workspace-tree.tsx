import { useViewModel } from 'mobx-view-model-solid';
import { Match, Switch } from 'solid-js';
import { isPageTab } from '@/features/workspace-navigation/model/tabs/page-tab';
import { t } from '@/shared/lib/i18n';
import { WorkspacePickerVM } from '../../../../model/workspace/workspace-picker';
import { WorkspaceItemRow } from './workspace-item-row';
import { WorkspaceTreeBranch } from './workspace-tree-branch';
import './workspace-tree.css';
export const WorkspaceTree = (props: { onClose: () => void }) => {
  const model = useViewModel(WorkspacePickerVM);

  return (
    <Switch
      fallback={
        <ul class="workspace-tree m-0 flex list-none flex-col gap-1 p-0">
          {model.treeItems.filter(isPageTab).map((item) => (
            <WorkspaceItemRow item={item} onClose={props.onClose} />
          ))}
          {model.branches.map((branch) => (
            <WorkspaceTreeBranch branch={branch} onClose={props.onClose} />
          ))}
        </ul>
      }
    >
      <Match when={model.picker.isMobile && !model.matchingTabs.length}>
        <p class="py-6 text-center text-fg-muted text-sm" role="status">
          {t('palette.noResults')}
        </p>
      </Match>
      <Match when={model.picker.isMobile && !model.picker.showProjects}>
        <ul
          class="workspace-tree workspace-tab-list"
          aria-label={t('workbench.openTabs')}
        >
          {model.matchingTabs.map(({ item, details }) => (
            <WorkspaceItemRow
              item={item}
              details={details}
              onClose={props.onClose}
            />
          ))}
        </ul>
      </Match>
    </Switch>
  );
};
