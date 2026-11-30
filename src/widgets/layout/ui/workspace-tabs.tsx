import { CodePullRequest, Timeline } from '@gravity-ui/icons';
import { withViewModel } from 'mobx-view-model-react';
import {
  getMergeRequestState,
  getMergeRequestStateColor,
} from '@/entities/gitlab-merge-requests';
import {
  isPipelinesNavItem,
  selectWorkspaceTab,
} from '@/features/workspace-navigation';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { ProjectAvatar } from '@/shared/ui/project-avatar';
import { WorkbenchItemTab } from '@/shared/ui/workbench/item-tab';
import { WorkbenchTabs } from '@/shared/ui/workbench/tabs';
import { WorkspacePicker } from '../components/workspace/workspace-picker';
import { WorkspaceTabsVM } from '../model/workspace/workspace-tabs';

export const WorkspaceTabs = withViewModel(WorkspaceTabsVM, ({ model }) => {
  const { routes, navigation, stores } = model.globals;
  const activeItemId =
    navigation.pipelines.activeItemId ?? navigation.mergeRequests.activeItemId;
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
        const status = isPipelines ? undefined : item.payload.status;
        const { connectionId, projectId } = item.payload;
        const repository = repositoriesByGroupId.get(item.groupId);
        const repositoryPath =
          repository?.title ||
          (isPipelines ? `#${projectId}` : item.payload.projectPath);
        const pageTitle = isPipelines
          ? t('pipelines.pipelines')
          : item.title || t('common.mergeRequest');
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
            icon={
              isPipelines ? (
                <Timeline className="size-4 text-brand" aria-hidden />
              ) : status ? (
                <CodePullRequest
                  className={cn(
                    'size-4',
                    getMergeRequestStateColor(getMergeRequestState(status)),
                  )}
                  aria-hidden
                />
              ) : undefined
            }
            targetRef={current ? activeTab : undefined}
            closeRef={current ? activeClose : undefined}
            onSelect={() => selectWorkspaceTab(model.globals, item)}
            onClose={(target) => {
              if (isPipelines) navigation.pipelines.close(item);
              else navigation.mergeRequests.close(item);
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
