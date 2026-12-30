import {
  actionBound,
  compareShallow,
  computed,
  observable,
  reaction,
} from '@xmob/core';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import type {
  GitLabGroupDC,
  GitLabProjectDC,
} from '@/shared/api/gitlab/data-contracts';
import type { GroupContents } from '@/shared/api/gitlab/endpoints/groups/get-group-overview';
import {
  createDescendantGroupsQuery,
  createNestedProjectsQuery,
} from '@/shared/api/gitlab/queries/groups';
import { visibleProject } from '@/shared/lib/gitlab/projects/visibility';
import { isReadUnavailable } from '@/shared/lib/query/transport-error';

type Entry = GitLabGroupDC | GitLabProjectDC;
type Listing = GroupContents & { group: GitLabGroupDC };

function normalize(term: string) {
  return term
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .toLowerCase();
}

export function filterGroupEntries(
  list: Listing,
  results: GroupContents,
  term: string,
) {
  const prefix = `${list.group.full_path.toLowerCase()}/`;
  const filter = normalize(term);
  const rows = new Map<string, { key: string; path: string; item: Entry }>();
  function add(item: Entry) {
    const project = 'path_with_namespace' in item;
    const path = project ? item.path_with_namespace : item.full_path;
    const key = (project ? 'p' : 'g') + item.id;
    if (
      !path ||
      !item.id ||
      !item.name ||
      !path.toLowerCase().startsWith(prefix)
    )
      return;
    if (project && !visibleProject(item)) return;
    const relative = path.slice(prefix.length).toLowerCase();
    if (
      !relative.includes(filter) &&
      !item.name.toLowerCase().includes(filter) &&
      !(filter.includes('/') && path.toLowerCase().includes(filter))
    )
      return;
    rows.set(key, { key, path, item });
  }
  list.subgroups.forEach(add);
  results.subgroups.forEach(add);
  list.projects.forEach(add);
  results.projects.forEach(add);
  return [...rows.values()];
}

export class GroupSearch {
  @observable accessor text = '';
  private timer?: ReturnType<typeof setTimeout>;
  private readonly groups;
  private readonly projects;

  constructor(
    private readonly globals: Workspace,
    private readonly current: () => Listing | undefined,
    signal: AbortSignal,
  ) {
    this.text = this.query;
    const options = {
      globals,
      abortSignal: signal,
      params: () => {
        const groupId = this.current()?.group.id;
        const search = this.query.split('/').filter(Boolean).at(-1);
        const account = globals.query.data.account;
        if (
          !groupId ||
          !search ||
          this.pending ||
          !globals.routes.group.isOpened ||
          (account && account !== globals.stores.settings.activeId)
        )
          return false;
        return { groupId, search };
      },
      queryOptions: { staleTime: 30_000, retry: false },
    };
    this.groups = createDescendantGroupsQuery(options);
    this.projects = createNestedProjectsQuery(options);
    reaction(
      () =>
        [
          this.query,
          globals.stores.settings.activeId,
          globals.routes.group.params?.groupPath,
        ] as const,
      () => {
        clearTimeout(this.timer);
        this.text = this.query;
      },
      { signal, equals: compareShallow },
    );
    signal.addEventListener('abort', () => clearTimeout(this.timer), {
      once: true,
    });
  }

  private get query() {
    if (this.globals.query.data.tab === 'merge-requests') return '';
    const value = this.globals.query.data.inGroup;
    return typeof value === 'string' ? value.trim() : '';
  }
  private get pending() {
    return this.text.trim() !== this.query;
  }
  get enabled() {
    return !!normalize(this.text);
  }
  @computed get rows() {
    const current = this.current();
    if (!current || !this.enabled) return [];
    return filterGroupEntries(
      current,
      {
        subgroups: this.groups.data?.pages.flatMap((page) => page.items) ?? [],
        projects: this.projects.data?.pages.flatMap((page) => page.items) ?? [],
      },
      this.text,
    );
  }
  private get sources() {
    return [this.groups, this.projects];
  }
  @computed get loading() {
    return (
      this.pending ||
      this.sources.some(
        (source) => source.isFetching && !isReadUnavailable(source),
      )
    );
  }
  @computed get incomplete() {
    return (
      !this.pending &&
      this.sources.some((source) => source.error || isReadUnavailable(source))
    );
  }
  @computed get more() {
    return this.sources.some(
      (source) => source.hasNextPage && !isReadUnavailable(source),
    );
  }
  @actionBound input(value: string) {
    this.text = value;
    clearTimeout(this.timer);
    if (this.enabled) this.timer = setTimeout(this.apply, 240);
    else this.apply();
  }
  @actionBound private apply() {
    if (
      !this.globals.routes.group.isOpened ||
      this.globals.query.data.tab === 'merge-requests'
    )
      return;
    this.globals.query.update(
      { inGroup: this.enabled ? this.text.trim() : null },
      { replace: true },
    );
  }
  @actionBound loadMore() {
    for (const source of this.sources)
      if (
        source.hasNextPage &&
        !source.isFetching &&
        !isReadUnavailable(source)
      )
        void source.fetchNextPage();
  }
  @actionBound retry() {
    for (const source of this.sources)
      if (source.error || isReadUnavailable(source)) void source.refetch();
  }
}
