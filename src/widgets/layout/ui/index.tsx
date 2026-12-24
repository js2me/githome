import {
  useCreateViewModel,
  type ViewModelProps,
  withViewModel,
} from 'mobx-view-model-solid';
import { For, type JSX, Suspense } from 'solid-js';
import { derived } from '@/shared/lib/solid/dom';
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
export const Layout = withViewModel(LayoutVM, (_props: LayoutProps) => {
  const model = _props.model;
  const cloud = derived(() => model.cloudSession);
  const palette = useCreateViewModel(CommandPaletteVM);
  const render = ({
    content,
    command,
    navigation,
    onHome,
  }: ForgeWorkspaceRegions) => (
    <div class="workbench">
      <AppNav
        model={model}
        command={
          command ??
          (!cloud.value &&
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
        {!cloud.value && (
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
      <CommandPalette model={palette} />
      {cloud.value ? (
        <For
          each={[
            JSON.stringify([
              cloud.value.id,
              cloud.value.credentialsRevision,
              cloud.value.provider,
            ]),
          ]}
        >
          {() => <ForgeWorkspace session={cloud.value!} render={render} />}
        </For>
      ) : (
        render({
          content: _props.children,
        })
      )}
    </GitLabConnectionProvider>
  );
});
