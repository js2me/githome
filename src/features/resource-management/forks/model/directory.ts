import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import type {
  ForkItem,
  ForkScope,
} from '@/shared/api/gitlab/endpoints/projects/forks/contracts';
import {
  type ForkFilter,
  type ForkOrder,
  listForks,
} from '@/shared/api/gitlab/endpoints/projects/forks/list';

export const filters = ['all', 'membership', 'archived'] as const;
export const orders = [
  'last_activity_at',
  'created_at',
  'star_count',
  'name',
] as const;

export class ForkDirectory {
  @observable accessor search = '';
  @observable accessor filter: ForkFilter = 'all';
  @observable accessor order: ForkOrder = 'last_activity_at';
  @observableRef accessor items: ForkItem[] = [];
  @observable accessor loading = false;
  @observable accessor failed = false;
  @observable accessor more = false;
  private page = 0;
  private request?: AbortController;
  private timer?: ReturnType<typeof setTimeout>;
  constructor(
    private readonly scope: ForkScope,
    signal: AbortSignal,
  ) {
    signal.addEventListener('abort', () => this.cancel(), { once: true });
  }
  private cancel() {
    clearTimeout(this.timer);
    this.request?.abort();
  }
  @actionBound change(field: 'search' | 'filter' | 'order', value: string) {
    if (field === 'search') this.search = value;
    if (field === 'filter')
      this.filter = filters.find((item) => item === value) ?? 'all';
    if (field === 'order')
      this.order = orders.find((item) => item === value) ?? 'last_activity_at';
    this.reset();
    this.loading = true;
    this.timer = setTimeout(this.load, field === 'search' ? 250 : 0);
  }
  @actionBound reset() {
    this.cancel();
    this.page = 0;
    this.more = false;
    this.failed = false;
    this.items = [];
  }
  @actionBound async load() {
    this.cancel();
    this.loading = true;
    this.failed = false;
    this.request = new AbortController();
    const { signal } = this.request;
    try {
      const page = await listForks(
        this.scope,
        this,
        signal,
        this.page + 1,
        this.items,
      );
      if (!signal.aborted)
        runInAction(() => {
          this.items = page.items;
          this.more = page.more;
          this.page++;
        });
    } catch {
      if (!signal.aborted)
        runInAction(() => {
          this.failed = true;
        });
    } finally {
      if (!signal.aborted)
        runInAction(() => {
          this.loading = false;
        });
    }
  }
}
