import {
  useCreateViewModel,
  type ViewModelProps,
  withViewModel,
} from 'mobx-view-model-react';
import { type ReactNode, Suspense } from 'react';
import { GitLabConnectionProvider } from '@/shared/lib/gitlab/connection/connection-context';
import { WorkbenchCommandTrigger } from '@/shared/ui/workbench/command-trigger';
import {
  ForgeWorkspace,
  type ForgeWorkspaceRegions,
} from '@/widgets/forge-workspace';
import { AppBreadcrumbs } from './components/navigation/app-breadcrumbs';
import { AppNav } from './components/navigation/app-nav';
import { CommandPalette } from './components/navigation/command-palette';
import { RefreshNotice } from './components/refresh-notice';
import { CommandPaletteVM } from './model/command-palette/command-palette';
import { LayoutVM } from './model/layout-vm';
import { ProjectSections } from './ui/project-sections';
import { WorkspaceTabs } from './ui/workspace-tabs';
import './ui/workbench.css';
import './ui/command-palette.css';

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
          tabs={<WorkspaceTabs />}
          onHome={onHome}
        />
        {navigation}
        {!cloud && (
          <>
            <AppBreadcrumbs />
            <ProjectSections />
          </>
        )}
        <RefreshNotice model={model.refreshShortcut} />
        <main className="workbench-main">
          <Suspense fallback={null}>{content}</Suspense>
        </main>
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

export type { LayoutVM } from './model/layout-vm';
export { openGitLabLink } from './model/links/open-gitlab-link';
