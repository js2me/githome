import { withViewModel } from 'mobx-view-model-react';
import type { ReactNode } from 'react';
import {
  activeWorkspaceTabId,
  dismissWorkspaceTab,
  isFilesNavItem,
  isForgePullRequestNavItem,
  isMergeRequestNavItem,
  isPipelinesNavItem,
  selectWorkspaceTab,
} from '@/features/workspace-navigation/model/workspace-tab';
import { t } from '@/shared/lib/i18n';
import { ProjectAvatar } from '@/shared/ui/project-avatar/ui';
import { WorkbenchTabs } from '@/shared/ui/workbench/ui';
import { WorkbenchItemTab } from '@/shared/ui/workbench/ui/components/item-tab';
import type { LayoutVM } from '../../../model/vm';
import {
  workspaceRepositoryPath,
  workspaceTabTitle,
} from '../../../model/workspace/workspace-tab-title';
import { WorkspaceTabsVM } from '../../../model/workspace/workspace-tabs';
import { WorkspaceTabIcon } from './switcher/workspace-tab-icon';
import { WorkspaceTabMenu } from './workspace-tab-menu';

type Props = {
  model: WorkspaceTabsVM;
  layout: LayoutVM;
  mobile: boolean;
  picker: ReactNode;
};

export const WorkspaceTabs = withViewModel(WorkspaceTabsVM, (props: Props) => {
  const { model, layout, mobile, picker } = props;
  const { routes, stores } = model.globals;
  const activeItemId = activeWorkspaceTabId(model.globals);
  const { items, repositoriesByGroupId } = model;
  const hasMobileTab = mobile && items.some((item) => item.id === activeItemId);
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
        picker={picker}
        homeRef={homeRef}
        homeCurrent={routes.home.isOpened && !hasMobileTab}
        currentPage={
          mobile && !hasMobileTab && !routes.home.isOpened
            ? layout.currentPageTitle
            : undefined
        }
        onHome={model.openHome}
        items={items.map((item) => {
          const current = item.id === activeItemId;
          const isMergeRequest = isMergeRequestNavItem(item);
          const { connectionId } = item.payload;
          const account =
            accounts.size > 1 ? accounts.get(connectionId) : undefined;
          const projectId =
            'projectId' in item.payload ? item.payload.projectId : null;
          const repository = repositoriesByGroupId.get(item.groupId);
          const repositoryPath = workspaceRepositoryPath(
            item,
            repository?.title,
          );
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
                layout.tabCommitUpdates.hasUnread(item.id)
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
                !mobile &&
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
