import { useViewModel, withViewModel } from 'mobx-view-model-solid';
import { createMemo, For, type JSX } from 'solid-js';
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
import { bindElement } from '@/shared/lib/solid/dom';
import { Display } from '@/shared/lib/solid/icons';
import { ProjectAvatar } from '@/shared/ui/project-avatar/ui';
import { WorkbenchTabs } from '@/shared/ui/workbench/ui';
import { WorkbenchItemTab } from '@/shared/ui/workbench/ui/components/item-tab';
import { LayoutVM } from '../../../model/vm';
import {
  workspaceRepositoryPath,
  workspaceTabTitle,
} from '../../../model/workspace/workspace-tab-title';
import { WorkspaceTabsVM } from '../../../model/workspace/workspace-tabs';
import { CurrentProjectSection } from './current-project-section';
import { QueueCount } from './queue-count';
import { QueueDiscardDialog } from './queue-discard-dialog';
import { WorkspaceTabIcon } from './switcher/workspace-tab-icon';
import { WorkspaceTabMenu } from './workspace-tab-menu';

type Props = {
  model: WorkspaceTabsVM;

  mobile: boolean;
  picker: JSX.Element;
};
export const WorkspaceTabs = withViewModel(WorkspaceTabsVM, (props: Props) => {
  const model = props.model;
  const layout = useViewModel(LayoutVM);
  const activeItemId = createMemo(() => activeWorkspaceTabId(model.globals));
  const localCurrent = () => model.globals.routes.localRepositories.isOpened;
  // MR metadata refreshes can replace a tab object while its button has focus.
  const tabs = createMemo(
    () => new Map(model.items.map((item) => [item.id, item])),
  );
  const hasMobileTab = createMemo(
    () =>
      props.mobile && model.items.some((item) => item.id === activeItemId()),
  );
  const accounts = createMemo(
    () =>
      new Map(
        model.globals.stores.settings.connectionOptions.map(({ id, label }) => [
          id,
          label,
        ]),
      ),
  );
  const gitlabAccounts = createMemo(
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
        homeCurrent={model.globals.routes.home.isOpened && !hasMobileTab()}
        currentPage={
          props.mobile &&
          !hasMobileTab() &&
          !model.globals.routes.home.isOpened &&
          !localCurrent()
            ? layout.currentPageTitle
            : undefined
        }
        onHome={model.openHome}
        items={
          <>
            {model.canOpenLocalRepositories && (
              <span
                class="workbench-tab workbench-tab-local"
                data-current={localCurrent()}
              >
                <button
                  ref={(element) =>
                    bindElement(element, () =>
                      localCurrent() ? model.tabFocus.activeTab : undefined,
                    )
                  }
                  type="button"
                  class="workbench-tab-target"
                  data-open-git
                  title={t('sync.title')}
                  aria-label={t('sync.title')}
                  aria-current={localCurrent() ? 'page' : undefined}
                  onClick={model.openLocalRepositories}
                >
                  <Display className="size-4" aria-hidden="true" />
                  <span>{t('sync.title')}</span>
                </button>
              </span>
            )}
            {!props.mobile && !activeItemId() && layout.projectId && (
              <CurrentProjectSection />
            )}
            <For each={Array.from(tabs().keys())}>
              {(id) => {
                const current = () => id === activeItemId();
                const tab = createMemo(() => {
                  const item = tabs().get(id)!;
                  const { connectionId } = item.payload;
                  const account =
                    accounts().size > 1
                      ? accounts().get(connectionId)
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
                // Selecting a tab replaces its metadata (lastOpenedAt). Keep
                // that update out of the avatar's reactive inputs.
                const projectId = createMemo(() => tab().projectId);
                const avatarUrl = createMemo(
                  () => tab().repository?.payload?.avatarUrl,
                );
                const projectName = createMemo(() => tab().repositoryPath);
                const connection = createMemo(
                  () => gitlabAccounts().get(tab().connectionId) ?? null,
                );
                return (
                  <WorkbenchItemTab
                    label={
                      tab().account
                        ? `${tab().account} · ${tab().label}`
                        : tab().label
                    }
                    title={tab().title}
                    account={tab().account}
                    current={current()}
                    notice={
                      layout.tabCommitUpdates.hasUnread(id)
                        ? t('navigation.newCommits')
                        : undefined
                    }
                    icon={
                      <>
                        <QueueCount
                          count={model.globals.navigation.files.queues.count(
                            id,
                          )}
                        />
                        <WorkspaceTabIcon
                          item={tab().item}
                          agentBusy={
                            isMergeRequestNavItem(tab().item) &&
                            model.globals.navigation.mergeRequests.isChatBusy(
                              id,
                            )
                          }
                        />
                      </>
                    }
                    targetRef={current() ? model.tabFocus.activeTab : undefined}
                    closeRef={
                      current() ? model.tabFocus.activeClose : undefined
                    }
                    closeKeyShortcuts={model.tabFocus.closeKeyShortcuts}
                    onSelect={() =>
                      selectWorkspaceTab(model.globals, tab().item)
                    }
                    onOpenMenu={(trigger, x, y) =>
                      model.tabMenu.show(tab().item, trigger, x, y)
                    }
                    menuExpanded={model.tabMenu.context?.tab.id === id}
                    onClose={(target) => {
                      dismissWorkspaceTab(model.globals, tab().item);
                      model.tabFocus.restoreFocus(target);
                    }}
                    avatar={
                      !props.mobile &&
                      projectId() !== null && (
                        <ProjectAvatar
                          id={projectId()!}
                          avatarUrl={avatarUrl()}
                          name={projectName()}
                          className="size-4 shrink-0 rounded-sm object-cover"
                          connection={connection()}
                        />
                      )
                    }
                  />
                );
              }}
            </For>
          </>
        }
      />
      <WorkspaceTabMenu />
      <QueueDiscardDialog />
    </>
  );
});
