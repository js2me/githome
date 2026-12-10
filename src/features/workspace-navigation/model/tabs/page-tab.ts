import {
  ACCOUNT_QUERY,
  accountLocation,
  isGitLabPath,
} from '@/shared/lib/navigation/account-location';
import type { NavTreeItem } from '@/shared/lib/navigation/nav-tree';
import type { Workspace } from '../workspace';

export type PageTab = NavTreeItem<
  'page',
  { href: string; connectionId: string }
>;
export const isPageTab = (item: NavTreeItem): item is PageTab =>
  item.kind === 'page';

export function currentPageTabId(workspace: Workspace) {
  const { pathname, search, hash } = workspace.history.location;
  const id = `page:${pathname}${search}${hash}`;
  return workspace.stores.navTree.items.some((item) => item.id === id)
    ? id
    : null;
}

export function connectPageLinks(workspace: Workspace, signal: AbortSignal) {
  function destination(event: MouseEvent) {
    if (
      event.button !== 1 ||
      event.defaultPrevented ||
      !(event.target instanceof Element)
    )
      return;
    const link = event.target.closest<HTMLElement>(
      'a[href], button, [data-workspace-href]',
    );
    const raw = link?.dataset.workspaceHref ?? link?.getAttribute('href');
    if (!link || !raw || raw.startsWith('#') || link.hasAttribute('download'))
      return;
    const url = URL.parse(raw, window.location.href);
    if (
      !url ||
      url.origin !== location.origin ||
      !(
        isGitLabPath(url.pathname) ||
        url.pathname.startsWith('/forge/') ||
        url.pathname === '/'
      )
    )
      return;
    const connectionId =
      accountLocation(url)?.id ?? workspace.stores.settings.activeSession?.id;
    if (!connectionId) return;
    if (
      !url.pathname.startsWith('/forge/') &&
      !url.searchParams.has(ACCOUNT_QUERY)
    )
      url.searchParams.set(ACCOUNT_QUERY, connectionId);
    const href = url.pathname + url.search + url.hash;
    const title =
      link.getAttribute('aria-label') ||
      link.title ||
      link.textContent?.trim() ||
      url.pathname;
    return {
      id: `page:${href}`,
      kind: 'page',
      groupId: '',
      title,
      payload: { href, connectionId },
    } satisfies PageTab;
  }
  document.addEventListener(
    'mousedown',
    (event) => {
      if (destination(event)) event.preventDefault();
    },
    { signal },
  );
  document.addEventListener(
    'auxclick',
    (event) => {
      const item = destination(event);
      if (!item) return;
      event.preventDefault();
      workspace.stores.navTree.upsertItem(item);
    },
    { signal },
  );
}
