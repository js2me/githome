import {
  actionBound,
  compareShallow,
  computed,
  observable,
  observableRef,
  reaction,
  runInAction,
} from '@xmob/core';
import { createRef } from 'yummies/mobx';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import { isMergeRequestNavItem } from '@/features/workspace-navigation/model/workspace-tab';
import { resolveGitlabQuickLink } from '@/shared/lib/gitlab/links/gitlab-url';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isOnline } from '@/shared/lib/query/connectivity';
import {
  isRepositorySearchScope,
  type RepositorySearchScope,
} from '@/shared/lib/repository-files/search';
import { openGitLabLink } from '../links/open-gitlab-link';
import type { LayoutVM } from '../vm';
import { readRecentTargets, rememberRecentTarget } from './recent';
import { PaletteRepositorySearch } from './repository-search';
import {
  CommandPaletteSearch,
  paletteMatches,
  parsePaletteIid,
} from './search';

export const paletteScopes = [
  'all',
  'projects',
  'requests',
  'actions',
  'files',
  'content',
] as const;
export type PaletteScope = (typeof paletteScopes)[number];

type OptionKind =
  | 'link'
  | 'project'
  | 'mr'
  | 'issues'
  | 'home'
  | 'files'
  | 'pipelines'
  | 'team'
  | 'analytics'
  | 'settings';

type Option = {
  id: string;
  kind: OptionKind;
  title: string;
  detail?: string;
  run: () => void;
};

type OptionGroup = {
  title: MessageKey;
  items: Option[];
};

export class CommandPaletteVM extends WorkspaceVM<{}, LayoutVM> {
  readonly dialog = createRef<HTMLDialogElement>();
  readonly input = createRef<HTMLInputElement>();
  @observableRef private accessor request: AbortController | undefined;
  @observable accessor link = '';
  @observable private accessor currentError: Error | null = null;

  @observable accessor opened = false;
  @observable accessor scope: PaletteScope = 'all';
  @observable private accessor activeId = '';

  readonly search = new CommandPaletteSearch(
    this.globals,
    this.unmountSignal,
    () => (this.opened && !this.gitlabLink ? this.link.trim() : null),
    () => this.scope === 'all' || this.scope === 'projects',
    () => this.scope === 'all' || this.scope === 'requests',
  );

  readonly repositorySearch = new PaletteRepositorySearch(
    this.parentViewModel,
    this.unmountSignal,
    (scope) =>
      this.opened &&
      (this.scope === 'all' || this.scope === scope) &&
      !this.gitlabLink,
    () => this.link,
  );

  @computed
  get scopes() {
    return paletteScopes.filter(
      (scope) =>
        this.repositorySearch.available || !isRepositorySearchScope(scope),
    );
  }

  @computed
  get repositoryScope() {
    return (
      isRepositorySearchScope(this.scope) && this.repositorySearch.available
    );
  }

  @computed
  get pending() {
    return Boolean(this.request);
  }

  @computed
  get loading() {
    return this.search.loading || this.repositorySearch.loading;
  }

  @computed
  get searchError() {
    if (
      isRepositorySearchScope(this.scope) &&
      this.repositorySearch.available
    ) {
      return this.repositorySearch.errorFor(this.scope);
    }
    if (this.search.error) return t('palette.searchFailed');
    return this.scope === 'all' && !this.loading && !this.groups.length
      ? this.repositorySearch.errorFor()
      : null;
  }

  @computed
  get searchHint() {
    return isRepositorySearchScope(this.scope) &&
      this.repositorySearch.available
      ? this.repositorySearch.searches[this.scope].hint
      : null;
  }

  @computed
  get gitlabLink() {
    if (this.repositoryScope) return null;
    return resolveGitlabQuickLink(
      this.link,
      this.globals.stores.settings.activeConnection?.gitlabUrl,
    );
  }

  get error() {
    return this.currentError?.message ?? '';
  }

  @computed
  get groups(): OptionGroup[] {
    if (!this.opened) return [];
    const term = this.link.trim();
    if (
      isRepositorySearchScope(this.scope) &&
      this.repositorySearch.available
    ) {
      const group = this.repositoryGroup(this.scope);
      return group.items.length ? [group] : [];
    }
    if (this.gitlabLink) {
      return [
        {
          title: 'palette.link',
          items: [
            {
              id: 'link',
              kind: 'link',
              title: t('palette.openLink'),
              detail: term,
              run: () => void this.openLink(),
            },
          ],
        },
      ];
    }

    const { stores, navigation, routes } = this.globals;
    const connectionId = stores.settings.activeId;
    const iid = parsePaletteIid(term);
    const showProjects = this.scope === 'all' || this.scope === 'projects';
    const showRequests = this.scope === 'all' || this.scope === 'requests';
    const openProject = (id: number) => {
      navigation.tabState.rememberPosition();
      void routes.repository.open(
        { projectId: String(id) },
        { mergeQuery: false },
      );
    };
    const matchesRequest = (number: number, title: string, detail: string) =>
      iid ? number === Number(iid) : paletteMatches(term, title, detail);
    const recentOptions = new Map<
      string,
      { openedAt: number; option: Option }
    >();
    const addRecent = (openedAt: number, option: Option) => {
      recentOptions.set(option.id, { openedAt, option });
    };
    for (const target of readRecentTargets(stores.repository.usageAccount)) {
      const { projectId, iid: number, title, path, openedAt } = target;
      if (number === undefined) {
        if (!showProjects || iid || !paletteMatches(term, title, path))
          continue;
        addRecent(openedAt, {
          id: `project-${projectId}`,
          kind: 'project',
          title,
          detail: path,
          run: () => openProject(projectId),
        });
      } else {
        const detail = `${path}!${number}`;
        if (
          !showRequests ||
          !connectionId ||
          !matchesRequest(number, title, detail)
        )
          continue;
        addRecent(openedAt, {
          id: `mr-${projectId}-${number}`,
          kind: 'mr',
          title,
          detail,
          run: () =>
            navigation.mergeRequests.open(
              connectionId,
              { id: projectId, path_with_namespace: path },
              number,
              title,
            ),
        });
      }
    }

    if (showRequests) {
      for (const item of stores.navTree.items.filter(isMergeRequestNavItem)) {
        const payload = item.payload;
        if (!payload || payload.connectionId !== connectionId) continue;
        const { projectId, projectPath, mergeRequestIid: number } = payload;
        const detail = `${projectPath}!${number}`;
        const title = item.title || detail;
        if (!matchesRequest(number, title, detail)) continue;
        addRecent(payload.lastOpenedAt ?? 0, {
          id: `mr-${projectId}-${number}`,
          kind: 'mr',
          title,
          detail,
          run: () => navigation.mergeRequests.select(item),
        });
      }
    }
    const recent = [...recentOptions.values()]
      .sort((a, b) => b.openedAt - a.openedAt)
      .slice(0, 8)
      .map(({ option }) => option);

    const seen = new Set(recent.map(({ id }) => id));
    const projects = this.search.projects
      .filter(({ id }) => !seen.has(`project-${id}`))
      .map(
        (project): Option => ({
          id: `project-${project.id}`,
          kind: 'project',
          title: project.name,
          detail: project.path_with_namespace,
          run: () => {
            stores.repository.setProject(project);
            openProject(project.id);
          },
        }),
      );

    const requests = connectionId
      ? this.search.mergeRequests.flatMap((request): Option[] => {
          const id = `mr-${request.project_id}-${request.iid}`;
          if (seen.has(id)) return [];
          seen.add(id);
          return [
            {
              id,
              kind: 'mr',
              title: request.title,
              detail: `${request.path}!${request.iid}`,
              run: () =>
                navigation.mergeRequests.open(
                  connectionId,
                  { id: request.project_id, path_with_namespace: request.path },
                  request.iid,
                  request.title,
                ),
            },
          ];
        })
      : [];

    const layout = this.parentViewModel;
    const repo = layout.repositoryBreadcrumb?.path_with_namespace;
    const shortcuts: Option[] = [];
    if (
      (routes.repository.isOpened || routes.repository.hasOpenedChildren) &&
      layout.projectIdParam
    ) {
      shortcuts.push(
        {
          id: 'overview',
          kind: 'project',
          title: t('workbench.overview'),
          detail: repo,
          run: layout.openRepository,
        },
        {
          id: 'files',
          kind: 'files',
          title: t('common.files'),
          detail: repo,
          run: layout.openFiles,
        },
        {
          id: 'reviews',
          kind: 'mr',
          title: t('common.mergeRequests'),
          detail: repo,
          run: layout.openMergeRequests,
        },
        {
          id: 'issues',
          kind: 'issues',
          title: t('issues.title'),
          detail: repo,
          run: layout.openIssues,
        },
        {
          id: 'pipelines',
          kind: 'pipelines',
          title: t('pipelines.pipelines'),
          detail: repo,
          run: layout.openPipelines,
        },
        {
          id: 'environments',
          kind: 'pipelines',
          title: t('environments.title'),
          detail: repo,
          run: layout.openEnvironments,
        },
        {
          id: 'team',
          kind: 'team',
          title: t('team.title'),
          detail: repo,
          run: layout.openTeam,
        },
        {
          id: 'analytics',
          kind: 'analytics',
          title: t('analytics.analytics'),
          detail: repo,
          run: layout.openAnalytics,
        },
        {
          id: 'projectSettings',
          kind: 'settings',
          title: t('settings.title'),
          detail: repo,
          run: layout.openProjectSettings,
        },
      );
    }

    shortcuts.push(
      {
        id: 'home',
        kind: 'home',
        title: t('palette.home'),
        run: layout.openHome,
      },
      {
        id: 'settings',
        kind: 'settings',
        title: t('settings.title'),
        run: () => layout.openSettings(),
      },
      {
        id: 'accounts',
        kind: 'team',
        title: t('settings.accounts'),
        run: layout.openAccountsSettings,
      },
    );

    const projectGroup: OptionGroup = {
      title: term ? 'home.projects' : 'home.starred',
      items: projects,
    };
    const recentGroup: OptionGroup = { title: 'palette.recent', items: recent };
    const shortcutGroup: OptionGroup = {
      title: 'palette.shortcuts',
      items:
        this.scope === 'all' || this.scope === 'actions'
          ? shortcuts.filter(({ title }) => paletteMatches(term, title))
          : [],
    };
    const requestGroup: OptionGroup = {
      title: 'common.mergeRequests',
      items: requests,
    };
    const preferProjects =
      term.includes('/') ||
      Boolean(term && projects[0]?.title.toLowerCase() === term.toLowerCase());
    const groups = !term
      ? [recentGroup, shortcutGroup, projectGroup, requestGroup]
      : preferProjects
        ? [projectGroup, recentGroup, shortcutGroup, requestGroup]
        : [recentGroup, shortcutGroup, projectGroup, requestGroup];
    if (this.scope === 'all' && term && this.repositorySearch.available) {
      groups.push(
        this.repositoryGroup('files'),
        this.repositoryGroup('content'),
      );
    }
    return groups.filter(({ items }) => items.length > 0);
  }

  private repositoryGroup(scope: RepositorySearchScope): OptionGroup {
    return {
      title: scope === 'content' ? 'files.contents' : 'common.files',
      items: this.repositorySearch.searches[scope].results.map(
        (result, index) => ({
          id: `repository-search-${scope}-${index}`,
          kind: 'files',
          title: result.title,
          detail: result.snippet
            ? `${result.path}${result.line ? `:${result.line}` : ''} · ${result.snippet.trim()}`
            : result.path,
          run: () => void this.repositorySearch.openResult(result),
        }),
      ),
    };
  }

  @computed
  private get options() {
    return this.groups.flatMap(({ items }) => items);
  }

  @computed
  get activeOption() {
    return (
      this.options.find(({ id }) => id === this.activeId) ?? this.options[0]
    );
  }

  @actionBound
  moveSelection(direction: -1 | 1) {
    if (!this.options.length || this.pending) return;
    const index = this.activeOption
      ? this.options.indexOf(this.activeOption)
      : 0;
    const next =
      (index + direction + this.options.length) % this.options.length;
    this.activeId = this.options[next].id;
  }

  @actionBound
  setScope(scope: PaletteScope) {
    if (this.pending || this.scope === scope || !this.scopes.includes(scope))
      return;
    this.scope = scope;
    this.search.schedule();
    this.activeId = '';
  }

  @actionBound
  moveScope(direction: -1 | 1) {
    const scopes = this.scopes;
    const index =
      (scopes.indexOf(this.scope) + direction + scopes.length) % scopes.length;
    this.setScope(scopes[index]);
  }

  revealOption(option: HTMLButtonElement | null) {
    option?.scrollIntoView({ block: 'nearest' });
  }

  @actionBound
  activate(option = this.activeOption) {
    if (!option || this.pending) return;
    if (option.kind !== 'link') this.dialog.current?.close();
    option.run();
  }

  protected willMount() {
    const { stores, navigation } = this.globals;
    reaction(
      isOnline,
      (online) => {
        if (
          online &&
          this.currentError instanceof LocalizedError &&
          this.currentError.key === 'connection.offline'
        )
          this.currentError = null;
      },
      { signal: this.unmountSignal },
    );
    const options = {
      fireImmediately: true,
      signal: this.unmountSignal,
      equals: compareShallow,
    };
    reaction(
      () => {
        const account = stores.repository.usageAccount;
        const project = this.parentViewModel.repositoryBreadcrumb;
        return account && project && !this.parentViewModel.cloudSession
          ? {
              account,
              projectId: project.id,
              title: project.name,
              path: project.path_with_namespace,
            }
          : null;
      },
      (project) => {
        if (project) rememberRecentTarget({ ...project, openedAt: Date.now() });
      },
      options,
    );
    reaction(
      () => {
        const account = stores.repository.usageAccount;
        const active = navigation.mergeRequests.activeItemId;
        if (!account || !active) return null;
        const item = stores.navTree.items.find(({ id }) => id === active);
        if (
          !item ||
          !isMergeRequestNavItem(item) ||
          !item.title ||
          !item.payload.projectPath
        )
          return null;
        return {
          account,
          projectId: item.payload.projectId,
          iid: item.payload.mergeRequestIid,
          title: item.title,
          path: item.payload.projectPath,
          openedAt: item.payload.lastOpenedAt ?? Date.now(),
        };
      },
      (request) => {
        if (request) rememberRecentTarget(request);
      },
      options,
    );
    document.addEventListener(
      'keydown',
      (event) => {
        if (
          !(event.ctrlKey || event.metaKey) ||
          event.code !== 'KeyK' ||
          event.altKey ||
          event.shiftKey ||
          event.defaultPrevented ||
          event.isComposing ||
          this.parentViewModel.cloudSession ||
          !this.globals.stores.settings.connections.length
        )
          return;
        if (this.dialog.current?.open) {
          event.preventDefault();
          if (!event.repeat) this.dialog.current.close();
          return;
        }
        if (document.querySelector('dialog:modal')) return;
        event.preventDefault();
        if (!event.repeat) this.open();
      },
      { signal: this.unmountSignal },
    );
  }

  protected didMount() {
    const desktop = window.githomeDesktop?.systemLinks;
    if (!desktop) return;

    const signal = this.unmountSignal;
    let draining = Promise.resolve();
    const receive = () => {
      draining = draining
        .then(async () => {
          if (signal.aborted) return;
          const links = await desktop.takePending();
          for (const link of links) {
            if (signal.aborted) return;
            this.open();
            this.setLink(link);
            await this.openLink();
          }
        })
        .catch(() => undefined);
    };
    const unsubscribe = desktop.subscribe(receive);
    signal.addEventListener('abort', unsubscribe, { once: true });
    receive();
  }

  @actionBound
  open() {
    this.reset();
    const dialog = this.dialog.current;
    if (dialog && !dialog.open) dialog.showModal();
    this.opened = !!dialog?.open;
    this.input.current?.focus();
  }

  @actionBound
  setLink(link: string) {
    this.request?.abort();
    this.request = undefined;
    this.link = link;
    this.currentError = null;
    this.activeId = '';
    this.search.schedule();
  }

  @actionBound
  reset() {
    this.opened = !!this.dialog.current?.open;
    this.scope = 'all';
    this.setLink('');
  }

  protected didUnmount() {
    this.request?.abort();
  }

  @actionBound
  async openLink() {
    const link = this.gitlabLink;
    if (this.pending || !link) return;
    const request = new AbortController();
    this.request = request;
    this.currentError = null;

    try {
      await openGitLabLink(this.globals, link, request.signal, () =>
        this.dialog.current?.close(),
      );
    } catch (error) {
      if (request.signal.aborted) return;
      runInAction(() => {
        this.currentError =
          error instanceof Error
            ? error
            : new LocalizedError('navigation.couldNotOpenTheMergeRequest');
      });
    } finally {
      if (!request.signal.aborted)
        runInAction(() => {
          this.request = undefined;
        });
    }
  }
}
