import { withViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { ProjectAvatar } from '@/shared/ui/project-avatar';
import { WorkbenchReviewTab } from '@/shared/ui/workbench/review-tab';
import { WorkbenchTabs } from '@/shared/ui/workbench/tabs';
import { WorkspacePicker } from '../components/workspace/workspace-picker';
import { WorkspaceTabsVM } from '../model/workspace/workspace-tabs';

export const WorkspaceTabs = withViewModel(WorkspaceTabsVM, ({ model }) => {
  const { routes, navigation, stores } = model.globals;
  const { activeItemId } = navigation.mergeRequests;
  const { items, repositoriesByGroupId } = model;
  const { activeTab, homeRef, restoreFocus } = model.tabFocus;

  return (
    <WorkbenchTabs
      picker={<WorkspacePicker />}
      homeRef={homeRef}
      homeCurrent={routes.home.isOpened}
      onHome={model.openHome}
      items={items.map((item) => {
        const current = item.id === activeItemId;
        const { connectionId, projectId, projectPath } = item.payload;
        const repository = repositoriesByGroupId.get(item.groupId);
        const repositoryPath = repository?.title || projectPath;
        const title = item.title || t('common.mergeRequest');
        const label = repositoryPath ? `${repositoryPath} · ${title}` : title;
        return (
          <WorkbenchReviewTab
            key={item.id}
            label={label}
            title={title}
            current={current}
            targetRef={current ? activeTab : undefined}
            onSelect={() => navigation.mergeRequests.select(item)}
            onClose={(target) => {
              navigation.mergeRequests.close(item);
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
