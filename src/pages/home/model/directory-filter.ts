import {
  actionBound,
  compareShallow,
  computed,
  observable,
  reaction,
} from '@xmob/core';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';

type Directory = 'projects' | 'groups';
export type HomeSection = Directory | 'requests';

// Keep the text responsive while the URL, history and network query update together.
export class DirectoryFilter {
  @observable accessor text = '';
  private timer?: ReturnType<typeof setTimeout>;

  constructor(
    private readonly globals: Workspace,
    private readonly directory: Directory,
    signal: AbortSignal,
  ) {
    this.text = this.search;
    reaction(
      () =>
        [
          this.search,
          this.active,
          this.globals.stores.settings.activeId,
        ] as const,
      () => {
        clearTimeout(this.timer);
        this.text = this.search;
      },
      { signal, equals: compareShallow },
    );
    signal.addEventListener('abort', () => clearTimeout(this.timer), {
      once: true,
    });
  }

  @computed get active() {
    const { account, explorer } = this.globals.query.data;
    return (
      this.globals.routes.home.isOpened &&
      (!account || account === this.globals.stores.settings.activeId) &&
      (explorer === 'groups') === (this.directory === 'groups')
    );
  }

  private get param() {
    return this.directory === 'projects' ? 'projectQ' : 'groupQ';
  }

  @computed get search() {
    const value = this.globals.query.data[this.param];
    return typeof value === 'string' ? value.trim() : '';
  }

  @computed get pending() {
    return this.text.trim() !== this.search;
  }

  @actionBound input(text: string) {
    this.text = text;
    clearTimeout(this.timer);
    if (text.trim()) this.timer = setTimeout(() => this.apply(), 220);
    else this.apply();
  }

  @actionBound apply(update: Record<string, string | null> = {}) {
    clearTimeout(this.timer);
    if (!this.active) return;
    const id = this.globals.stores.settings.activeId;
    this.globals.query.update(
      {
        ...update,
        [this.param]: this.text.trim() || null,
        ...(id ? { account: id } : {}),
      },
      { replace: true },
    );
  }

  @computed get section(): HomeSection {
    const tab = this.globals.query.data.explorer;
    return tab === 'projects' || tab === 'groups' ? tab : 'requests';
  }

  @actionBound show(section: HomeSection) {
    if (!this.globals.routes.home.isOpened || section === this.section) return;
    const id = this.globals.stores.settings.activeId;
    this.globals.query.update(
      {
        explorer: section === 'requests' ? null : section,
        ...(id ? { account: id } : {}),
      },
      { replace: true },
    );
  }
}
