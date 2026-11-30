import { observer } from 'mobx-react-lite';
import { WorkbenchItemTab } from '@/shared/ui/workbench/item-tab';
import { WorkbenchPicker } from '@/shared/ui/workbench/picker';
import { WorkbenchTabs } from '@/shared/ui/workbench/tabs';
import type { GithubNavigation } from '../../../model/github/navigation/inbox';
import { GithubWorkspaceTree } from './workspace-tree';

export const GithubWorkspaceTabs = observer(
  ({ model }: { model: GithubNavigation }) => {
    const { homeRef, activeTab, activeClose, restoreFocus } = model.tabFocus;
    return (
      <WorkbenchTabs
        homeRef={homeRef}
        homeCurrent={model.parent.globals.routes.home.isOpened}
        onHome={model.openHome}
        picker={
          <WorkbenchPicker
            model={model.picker}
            count={model.tabs.length}
            renderTree={(onClose) => (
              <GithubWorkspaceTree model={model} onClose={onClose} />
            )}
          />
        }
        items={model.tabs.map((tab) => {
          const key = `${tab.repository}#${tab.number}`;
          const current = model.isCurrent(tab);
          return (
            <WorkbenchItemTab
              key={key}
              label={`${key} · ${tab.title}`}
              title={tab.title}
              current={current}
              targetRef={current ? activeTab : undefined}
              closeRef={current ? activeClose : undefined}
              onSelect={() => model.select(tab)}
              onClose={(target) => {
                model.dismiss(tab);
                restoreFocus(target);
              }}
            />
          );
        })}
      />
    );
  },
);
