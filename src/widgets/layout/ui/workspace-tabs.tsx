import { withViewModel } from 'mobx-view-model-react';
import {
  activeWorkspaceTabId,
  dismissWorkspaceTab,
  isMergeRequestNavItem,
  isPipelinesNavItem,
  selectWorkspaceTab,
} from '@/features/workspace-navigation';
import { ProjectAvatar } from '@/shared/ui/project-avatar';
import { WorkbenchItemTab } from '@/shared/ui/workbench/item-tab';
import { WorkbenchTabs } from '@/shared/ui/workbench/tabs';
import { WorkspacePicker } from '../components/workspace/workspace-picker';
import { WorkspaceTabIcon } from '../components/workspace/workspace-tab-icon';
import { workspaceTabTitle } from '../model/workspace/workspace-tab-title';
import { WorkspaceTabsVM } from '../model/workspace/workspace-tabs';

export const WorkspaceTabs = withViewModel(WorkspaceTabsVM, ({ model }) => {
  const { routes, stores } = model.globals;
  const activeItemId = activeWorkspaceTabId(model.globals);
  const { items, repositoriesByGroupId } = model;
  const { activeTab, activeClose, homeRef, restoreFocus } = model.tabFocus;

  return (
    <WorkbenchTabs
      picker={<WorkspacePicker />}
      homeRef={homeRef}
      homeCurrent={routes.home.isOpened}
      onHome={model.openHome}
      items={items.map((item) => {
        const current = item.id === activeItemId;
        const isPipelines = isPipelinesNavItem(item);
        const isMergeRequest = isMergeRequestNavItem(item);
        const { connectionId, projectId } = item.payload;
        const repository = repositoriesByGroupId.get(item.groupId);
        const repositoryPath =
          repository?.title ||
          (isMergeRequest ? item.payload.projectPath : `#${projectId}`);
        const pageTitle = workspaceTabTitle(item);
        const title = isPipelines
          ? `${pageTitle} · ${repositoryPath.split('/').at(-1)}`
          : pageTitle;
        const label = repositoryPath
          ? `${repositoryPath} · ${pageTitle}`
          : pageTitle;
        return (
          <WorkbenchItemTab
            key={item.id}
            label={label}
            title={title}
            current={current}
            icon={<WorkspaceTabIcon item={item} />}
            targetRef={current ? activeTab : undefined}
            closeRef={current ? activeClose : undefined}
            onSelect={() => selectWorkspaceTab(model.globals, item)}
            onClose={(target) => {
              dismissWorkspaceTab(model.globals, item);
              restoreFocus(target);
            }}
            avatar={
              <ProjectAvatar
                id={projectId}
                avatarUrl={repository?.payload?.avatarUrl}
                name={repositoryPath}
                className="size-4 shrink-0 rounded-sm object-cover"
                connection={
                  stores.settings.connections.find(
                    ({ id }) => id === connectionId,
                  ) ?? null
                }
              />
            }
          />
        );
      })}
    />
  );
});
