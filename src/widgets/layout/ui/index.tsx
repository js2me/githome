import {
  ActiveViewModelProvider,
  useCreateViewModel,
  type ViewModelProps,
  withViewModel,
} from 'mobx-view-model-solid';
import { type JSX, Show, Suspense } from 'solid-js';
import { GitLabConnectionProvider } from '@/shared/ui/gitlab-connection-provider/ui';
import { WorkbenchCommandTrigger } from '@/shared/ui/workbench/ui/components/command-trigger';
import {
  ForgeWorkspace,
  type ForgeWorkspaceRegions,
} from '@/widgets/forge-workspace/ui';
import { CommandPaletteVM } from '../model/command-palette/vm';
import { LayoutVM } from '../model/vm';
import { AppBreadcrumbs } from './components/navigation/app-breadcrumbs';
import { AppNav } from './components/navigation/app-nav';
import { CommandPalette } from './components/navigation/command-palette';
import { RefreshNotice } from './components/refresh-notice';
import { ProjectSections } from './components/workspace/project-sections';
import './workbench.css';
import './components/navigation/command-palette.css';
export interface LayoutProps extends ViewModelProps<LayoutVM> {
  children: JSX.Element;
}
export const Layout = withViewModel(LayoutVM, (props: LayoutProps) => {
  const model = props.model;

  const palette = useCreateViewModel(CommandPaletteVM);
  const render = ({
    content,
    command,
    navigation,
    onHome,
  }: ForgeWorkspaceRegions) => (
    <div class="workbench">
      <AppNav
        command={
          command ??
          (!model.cloudSession &&
            model.globals.stores.settings.connections.length > 0 && (
              <WorkbenchCommandTrigger onClick={palette.open} />
            ))
        }
        onHome={onHome}
      />
      <RefreshNotice model={model.refreshShortcut} />
      <div
        class="workbench-body"
        data-sidebar-side={model.appSettings.mobileSidebarSide}
      >
        {navigation}
        {!model.cloudSession && (
          <>
            <AppBreadcrumbs />
            <ProjectSections />
          </>
        )}
        <main class="workbench-main">
          <Suspense fallback={null}>{content}</Suspense>
        </main>
      </div>
    </div>
  );
  return (
    <GitLabConnectionProvider
      connection={model.globals.stores.settings.activeConnection}
    >
      <ActiveViewModelProvider value={palette}>
        <CommandPalette />
      </ActiveViewModelProvider>
      {model.cloudSession ? (
        <Show
          when={JSON.stringify([
            model.cloudSession.id,
            model.cloudSession.credentialsRevision,
            model.cloudSession.provider,
          ])}
          keyed
        >
          <ForgeWorkspace session={model.cloudSession!} render={render} />
        </Show>
      ) : (
        render({
          content: props.children,
        })
      )}
    </GitLabConnectionProvider>
  );
});
