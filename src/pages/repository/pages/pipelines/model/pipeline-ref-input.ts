import {
  actionBound,
  computed,
  observable,
  reaction,
  runInAction,
} from '@xmob/core';
import {
  createProjectBranchSuggestionsQuery,
  createProjectTagSuggestionsQuery,
} from '@/shared/api/gitlab/queries/repository';
import { VM } from '@/shared/lib/view-models/vm';
import type { PipelineList } from './pipeline-list';
import { rankBranchSuggestions } from './rank-branch-suggestions';

type RefKind = 'branches' | 'tags';

export class PipelineRefInputVM extends VM<{ list: PipelineList }> {
  @observable accessor isOpen = false;
  @observable private accessor search: string | null = null;
  @observable private accessor activeKey: string | null = null;

  private readonly queryOptions = { staleTime: 60_000, retry: false } as const;

  private readonly branches = createProjectBranchSuggestionsQuery({
    globals: this.globals,
    abortSignal: this.unmountSignal,
    queryOptions: this.queryOptions,
    params: () => !this.payload.list.state.latestByTag && this.searchParams,
  });

  private readonly tags = createProjectTagSuggestionsQuery({
    globals: this.globals,
    abortSignal: this.unmountSignal,
    queryOptions: this.queryOptions,
    params: () => this.searchParams,
  });

  private get searchParams() {
    const { projectId } = this.payload.list;
    const { search } = this;
    return projectId !== null && search !== null && search === this.draft
      ? { projectId, search }
      : false;
  }

  private get draft() {
    return this.isOpen ? this.payload.list.state.refSearch.trim() : null;
  }

  override willMount() {
    let timer: ReturnType<typeof setTimeout> | undefined;
    reaction(
      () => this.draft,
      (draft, previous) => {
        clearTimeout(timer);
        this.activeKey = null;
        this.search = null;
        if (draft === null) return;
        if (previous === null || !draft) {
          this.search = draft;
        } else {
          timer = setTimeout(() => {
            runInAction(() => {
              this.search = draft;
            });
          }, 200);
        }
      },
      { signal: this.unmountSignal },
    );
    this.unmountSignal.addEventListener('abort', () => clearTimeout(timer), {
      once: true,
    });
  }

  @computed
  get options() {
    if (!this.isOpen || this.search !== this.draft) return [];
    return [
      ...rankBranchSuggestions(this.branches.data ?? []).map(({ name }) => ({
        key: `branches:${name}`,
        kind: 'branches' as const,
        name,
      })),
      ...(this.tags.data ?? []).map(({ name }) => ({
        key: `tags:${name}`,
        kind: 'tags' as const,
        name,
      })),
    ];
  }

  get activeIndex() {
    return this.options.findIndex(({ key }) => key === this.activeKey);
  }

  @actionBound
  open() {
    this.isOpen = true;
  }

  @actionBound
  close() {
    this.isOpen = false;
  }

  @actionBound
  moveSelection(direction: 1 | -1) {
    const { options, activeIndex } = this;
    if (!options.length) return -1;
    const index =
      activeIndex < 0
        ? direction === 1
          ? 0
          : options.length - 1
        : (activeIndex + direction + options.length) % options.length;
    this.activeKey = options[index].key;
    return index;
  }

  @actionBound
  select(name: string, kind: RefKind) {
    this.payload.list.selectRefFilter(name, kind);
    this.close();
  }
}
