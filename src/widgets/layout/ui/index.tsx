import {
  useCreateViewModel,
  type ViewModelProps,
  withViewModel,
} from 'mobx-view-model-react';
import { type ReactNode, Suspense } from 'react';
import { GitLabConnectionProvider } from '@/shared/ui/gitlab-connection-provider/ui';
import { WorkbenchCommandTrigger } from '@/shared/ui/workbench/ui/components/command-trigger';
import {
  ForgeWorkspace,
  type ForgeWorkspaceRegions,
} from '@/widgets/forge-workspace/ui';
import { CommandPaletteVM } from '../model/command-palette/command-palette';
import { LayoutVM } from '../model/vm';
import { AppBreadcrumbs } from './components/navigation/app-breadcrumbs';
import { AppNav } from './components/navigation/app-nav';
import { CommandPalette } from './components/navigation/command-palette';
import { RefreshNotice } from './components/refresh-notice';
import { ProjectSections } from './components/workspace/project-sections';
import { WorkspaceTabs } from './components/workspace/workspace-tabs';
import './workbench.css';
import './components/navigation/command-palette.css';

export interface LayoutProps extends ViewModelProps<LayoutVM> {
  children: ReactNode;
}

export const Layout = withViewModel(
  LayoutVM,
  ({ model, children }: LayoutProps) => {
    const { stores } = model.globals;
    const cloud = model.cloudSession;
    const palette = useCreateViewModel(CommandPaletteVM);

    const render = ({
      content,
      command,
      navigation,
      onHome,
    }: ForgeWorkspaceRegions) => (
      <div className="workbench">
        <AppNav
          model={model}
          command={
            command ??
            (!cloud && stores.settings.connections.length > 0 && (
              <WorkbenchCommandTrigger onClick={palette.open} />
            ))
          }
          tabs={<WorkspaceTabs updates={model.tabCommitUpdates} />}
          onHome={onHome}
        />
        <RefreshNotice model={model.refreshShortcut} />
        <div className="workbench-body">
          {navigation}
          {!cloud && (
            <>
              <AppBreadcrumbs />
              <ProjectSections />
            </>
          )}
          <main className="workbench-main">
            <Suspense fallback={null}>{content}</Suspense>
          </main>
        </div>
      </div>
    );

    return (
      <GitLabConnectionProvider connection={stores.settings.activeConnection}>
        <CommandPalette model={palette} />
        {cloud ? (
          <ForgeWorkspace
            key={JSON.stringify([
              cloud.id,
              cloud.credentialsRevision,
              cloud.provider,
            ])}
            session={cloud}
            render={render}
          />
        ) : (
          render({ content: children })
        )}
      </GitLabConnectionProvider>
    );
  },
);
