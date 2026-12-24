import { withViewModel } from 'mobx-view-model-solid';
import { For, type JSX } from 'solid-js';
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
import { derived } from '@/shared/lib/solid/dom';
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
  picker: JSX.Element;
};
export const WorkspaceTabs = withViewModel(WorkspaceTabsVM, (props: Props) => {
  const model = props.model;
  const activeItemId = derived(() => activeWorkspaceTabId(model.globals));
  // MR metadata refreshes can replace a tab object while its button has focus.
  const tabs = derived(
    () => new Map(model.items.map((item) => [item.id, item])),
  );
  const hasMobileTab = derived(
    () =>
      props.mobile &&
      model.items.some((item) => item.id === activeItemId.value),
  );
  const accounts = derived(
    () =>
      new Map(
        model.globals.stores.settings.connectionOptions.map(({ id, label }) => [
          id,
          label,
        ]),
      ),
  );
  const gitlabAccounts = derived(
    () =>
      new Map(
        model.globals.stores.settings.connections.map((connection) => [
          connection.id,
          connection,
        ]),
      ),
  );
  return (
    <>
      <WorkbenchTabs
        picker={props.picker}
        homeRef={model.tabFocus.homeRef}
        homeCurrent={model.globals.routes.home.isOpened && !hasMobileTab.value}
        currentPage={
          props.mobile &&
          !hasMobileTab.value &&
          !model.globals.routes.home.isOpened
            ? props.layout.currentPageTitle
            : undefined
        }
        onHome={model.openHome}
        items={
          <For each={Array.from(tabs.value.keys())}>
            {(id) => {
              const current = () => id === activeItemId.value;
              const tab = derived(() => {
                const item = tabs.value.get(id)!;
                const { connectionId } = item.payload;
                const account =
                  accounts.value.size > 1
                    ? accounts.value.get(connectionId)
                    : undefined;
                const projectId =
                  'projectId' in item.payload ? item.payload.projectId : null;
                const repository = model.repositoriesByGroupId.get(
                  item.groupId,
                );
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
                return {
                  account,
                  item,
                  connectionId,
                  projectId,
                  repository,
                  repositoryPath,
                  title,
                  label,
                };
              });
              return (
                <WorkbenchItemTab
                  label={
                    tab.value.account
                      ? `${tab.value.account} · ${tab.value.label}`
                      : tab.value.label
                  }
                  title={tab.value.title}
                  account={tab.value.account}
                  current={current()}
                  notice={
                    props.layout.tabCommitUpdates.hasUnread(id)
                      ? t('navigation.newCommits')
                      : undefined
                  }
                  icon={
                    <WorkspaceTabIcon
                      item={tab.value.item}
                      agentBusy={
                        isMergeRequestNavItem(tab.value.item) &&
                        model.globals.navigation.mergeRequests.isChatBusy(id)
                      }
                    />
                  }
                  targetRef={current() ? model.tabFocus.activeTab : undefined}
                  closeRef={current() ? model.tabFocus.activeClose : undefined}
                  closeKeyShortcuts={model.tabFocus.closeKeyShortcuts}
                  onSelect={() =>
                    selectWorkspaceTab(model.globals, tab.value.item)
                  }
                  onOpenMenu={(trigger, x, y) =>
                    model.tabMenu.show(tab.value.item, trigger, x, y)
                  }
                  menuExpanded={model.tabMenu.context?.tab.id === id}
                  onClose={(target) => {
                    dismissWorkspaceTab(model.globals, tab.value.item);
                    model.tabFocus.restoreFocus(target);
                  }}
                  avatar={
                    !props.mobile &&
                    tab.value.projectId !== null && (
                      <ProjectAvatar
                        id={tab.value.projectId!}
                        avatarUrl={tab.value.repository?.payload?.avatarUrl}
                        name={tab.value.repositoryPath}
                        className="size-4 shrink-0 rounded-sm object-cover"
                        connection={
                          gitlabAccounts.value.get(tab.value.connectionId) ??
                          null
                        }
                      />
                    )
                  }
                />
              );
            }}
          </For>
        }
      />
      <WorkspaceTabMenu model={model} />
    </>
  );
});
