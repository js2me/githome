import { withViewModel } from 'mobx-view-model-react';
import {
  activeWorkspaceTabId,
  dismissWorkspaceTab,
  isFilesNavItem,
  isForgePullRequestNavItem,
  isForgeWorkspaceTab,
  isMergeRequestNavItem,
  isPipelinesNavItem,
  selectWorkspaceTab,
} from '@/features/workspace-navigation/model/workspace-tab';
import { t } from '@/shared/lib/i18n';
import { ProjectAvatar } from '@/shared/ui/project-avatar/ui';
import { WorkbenchTabs } from '@/shared/ui/workbench/ui';
import { WorkbenchItemTab } from '@/shared/ui/workbench/ui/components/item-tab';
import type { TabCommitUpdates } from '../../../model/workspace/tab-commit-updates';
import { workspaceTabTitle } from '../../../model/workspace/workspace-tab-title';
import { WorkspaceTabsVM } from '../../../model/workspace/workspace-tabs';
import { WorkspacePicker } from './switcher/workspace-picker';
import { WorkspaceTabIcon } from './switcher/workspace-tab-icon';
import { WorkspaceTabMenu } from './workspace-tab-menu';

type Props = {
  model: WorkspaceTabsVM;
  updates: TabCommitUpdates;
};

export const WorkspaceTabs = withViewModel(WorkspaceTabsVM, (props: Props) => {
  const { model, updates } = props;
  const { routes, stores } = model.globals;
  const activeItemId = activeWorkspaceTabId(model.globals);
  const { items, repositoriesByGroupId } = model;
  const accounts = new Map(
    stores.settings.connectionOptions.map(({ id, label }) => [id, label]),
  );
  const gitlabAccounts = new Map(
    stores.settings.connections.map((connection) => [
      connection.id,
      connection,
    ]),
  );
  const { activeTab, activeClose, closeKeyShortcuts, homeRef, restoreFocus } =
    model.tabFocus;

  return (
    <>
      <WorkbenchTabs
        picker={<WorkspacePicker />}
        homeRef={homeRef}
        homeCurrent={routes.home.isOpened}
        onHome={model.openHome}
        items={items.map((item) => {
          const current = item.id === activeItemId;
          const isMergeRequest = isMergeRequestNavItem(item);
          const { connectionId } = item.payload;
          const account =
            accounts.size > 1 ? accounts.get(connectionId) : undefined;
          const isForge = isForgeWorkspaceTab(item);
          const projectId = isForge ? null : item.payload.projectId;
          const repository = repositoriesByGroupId.get(item.groupId);
          const repositoryPath = isForge
            ? `${item.payload.owner}/${item.payload.repo}`
            : repository?.title ||
              (isMergeRequest ? item.payload.projectPath : `#${projectId}`);
          const pageTitle = workspaceTabTitle(item);
          const title =
            isPipelinesNavItem(item) || isFilesNavItem(item)
              ? `${pageTitle} · ${repositoryPath.split('/').at(-1)}`
              : pageTitle;
          const label = isForgePullRequestNavItem(item)
            ? `${repositoryPath}#${item.payload.number} · ${pageTitle}`
            : repositoryPath
              ? `${repositoryPath} · ${pageTitle}`
              : pageTitle;
          return (
            <WorkbenchItemTab
              key={item.id}
              label={account ? `${account} · ${label}` : label}
              title={title}
              account={account}
              current={current}
              notice={
                updates.hasUnread(item.id)
                  ? t('navigation.newCommits')
                  : undefined
              }
              icon={
                <WorkspaceTabIcon
                  item={item}
                  agentBusy={
                    isMergeRequest &&
                    model.globals.navigation.mergeRequests.isChatBusy(item.id)
                  }
                />
              }
              targetRef={current ? activeTab : undefined}
              closeRef={current ? activeClose : undefined}
              closeKeyShortcuts={closeKeyShortcuts}
              onSelect={() => selectWorkspaceTab(model.globals, item)}
              onOpenMenu={(trigger, x, y) =>
                model.tabMenu.show(item, trigger, x, y)
              }
              menuExpanded={model.tabMenu.context?.tab.id === item.id}
              onClose={(target) => {
                dismissWorkspaceTab(model.globals, item);
                restoreFocus(target);
              }}
              avatar={
                projectId !== null && (
                  <ProjectAvatar
                    id={projectId}
                    avatarUrl={repository?.payload?.avatarUrl}
                    name={repositoryPath}
                    className="size-4 shrink-0 rounded-sm object-cover"
                    connection={gitlabAccounts.get(connectionId) ?? null}
                  />
                )
              }
            />
          );
        })}
      />
      <WorkspaceTabMenu model={model} />
    </>
  );
});
