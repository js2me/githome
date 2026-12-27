import { Capacitor } from '@capacitor/core';
import { compareShallow, reaction } from '@xmob/core';
import {
  activeWorkspaceTabId,
  isWorkspaceTab,
} from '@/features/workspace-navigation/model/workspace-tab';
import { appStorage } from '@/shared/lib/storage';
import type { AppWorkspace } from './app-workspace';

type LastTab = {
  id: string;
  pathname: string;
  search: string;
  hash: string;
};

const lastTabKey = appStorage.key<LastTab | null>('last-workspace-tab', null);

export function resumeWorkspaceTab(workspace: AppWorkspace) {
  // A normal browser visit to the homepage should stay on the homepage.
  if (!window.githomeDesktop && !Capacitor.isNativePlatform()) return;

  const { history, stores } = workspace;
  const { pathname, search, hash } = history.location;
  const saved = lastTabKey.value;
  if (
    pathname === '/' &&
    !search &&
    !hash &&
    saved &&
    stores.navTree.items.some(
      (item) => item.id === saved.id && isWorkspaceTab(item),
    )
  ) {
    history.replace({
      pathname: saved.pathname,
      search: saved.search,
      hash: saved.hash,
    });
  }

  reaction(
    () => {
      const id = activeWorkspaceTabId(workspace);
      if (!id) return null;
      const { pathname, search, hash } = history.location;
      return { id, pathname, search, hash };
    },
    (tab) => {
      lastTabKey.value = tab;
    },
    { fireImmediately: true, equals: compareShallow },
  );
}
