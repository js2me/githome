import { actionBound, computed, observable, reaction, runInAction } from 'mobx';
import { createProjectRefSuggestionsQuery } from '@/shared/api/gitlab/queries/repository';
import { VM } from '@/shared/lib/view-models/vm';
import type { PipelineList } from './pipeline-list';

const kinds = ['branches', 'tags'] as const;

export class PipelineRefInputVM extends VM<{ list: PipelineList }> {
  @observable accessor isOpen = false;
  @observable private accessor search: string | null = null;
  @observable private accessor activeKey: string | null = null;

  private readonly queries = kinds.map((kind) => ({
    kind,
    query: createProjectRefSuggestionsQuery({
      globals: this.globals,
      abortSignal: this.unmountSignal,
      queryOptions: { staleTime: 60_000, retry: false },
      params: () => {
        const { projectId, state } = this.payload.list;
        const { search } = this;
        return projectId !== null &&
          search !== null &&
          search === this.draft &&
          (!state.latestByTag || kind === 'tags')
          ? { projectId, kind, search }
          : false;
      },
    }),
  }));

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
    return this.queries.flatMap(({ kind, query }) =>
      (query.data ?? []).map(({ name }) => ({
        key: `${kind}:${name}`,
        kind,
        name,
      })),
    );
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
  select(name: string, kind: (typeof kinds)[number]) {
    this.payload.list.selectRefFilter(name, kind);
    this.close();
  }
}
