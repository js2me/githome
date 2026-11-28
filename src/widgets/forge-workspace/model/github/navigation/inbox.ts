import { actionBound, computed, observable } from 'mobx';
import { createRef } from 'yummies/mobx';
import { parseGithubResource } from '@/shared/api/github/workspace/navigation/inbox';
import { forgeKey } from '@/shared/lib/forge/keys';
import {
  createForgeAccountQuery,
  createForgeList,
} from '@/shared/lib/forge/queries';
import { GithubWorkspacePart } from '../workspace-part';

interface Tab {
  repository: string;
  number: number;
  title: string;
}

export class GithubNavigation extends GithubWorkspacePart {
  readonly input = createRef<HTMLInputElement>();
  @observable accessor mode: 'review' | 'mine' = 'review';
  @observable accessor search = '';
  @observable accessor draft = '';
  @observable accessor tabs: Tab[] = [];

  @computed get session() {
    const { session } = this.parent.payload;
    return session.github ? session : null;
  }

  readonly account = createForgeAccountQuery(
    () => (this.session && !this.parent.repository ? this.session : null),
    this.parent.unmountSignal,
  );

  readonly inbox = createForgeList(
    this.parent.unmountSignal,
    () => {
      const session = this.session;
      const github = session?.github;
      const username = this.account.data?.username;
      return session && github && username && !this.parent.repository
        ? { session, github, username, mode: this.mode, search: this.search }
        : null;
    },
    ({ session, username, mode, search }) =>
      forgeKey(session, 'inbox', username, mode, search),
    ({ github, username, mode, search }, cursor, signal) =>
      github.listInbox(username, mode, search, cursor, signal),
  );

  @actionBound setMode(value: 'review' | 'mine') {
    this.mode = value;
  }
  @actionBound setDraft(value: string) {
    this.draft = value;
  }
  @actionBound submit() {
    const value = this.draft.trim();
    const resource = parseGithubResource(value);
    if (resource) {
      this.parent.openGithubResource(resource.repository, resource.number);
      this.draft = '';
    } else {
      this.search = value;
      if (this.parent.repository) void this.parent.globals.routes.home.open();
    }
  }

  private get tabKey() {
    const session = this.session;
    return `githome:github-workspace:${session?.id}:${session?.credentialsRevision ?? 'original'}`;
  }

  @actionBound restoreTabs() {
    if (!this.session) return;
    try {
      const tabs: unknown = JSON.parse(
        localStorage.getItem(this.tabKey) ?? '[]',
      );
      if (!Array.isArray(tabs)) return;
      this.tabs = tabs
        .filter(
          (tab): tab is Tab =>
            typeof tab?.title === 'string' &&
            typeof tab.repository === 'string' &&
            Number.isSafeInteger(tab.number) &&
            tab.number > 0 &&
            Boolean(parseGithubResource(`${tab.repository}#${tab.number}`)),
        )
        .slice(-15);
    } catch {
      // Navigation still works when local storage is unavailable.
    }
  }

  private saveTabs() {
    try {
      localStorage.setItem(this.tabKey, JSON.stringify(this.tabs));
    } catch {
      /* Storage is optional. */
    }
  }

  @actionBound syncTab(tab: Tab | null) {
    if (!this.session || !tab) return;
    const index = this.tabs.findIndex(
      (item) =>
        item.repository === tab.repository && item.number === tab.number,
    );
    if (index >= 0) this.tabs[index] = tab;
    else this.tabs = [...this.tabs, tab].slice(-15);
    this.saveTabs();
  }

  @actionBound dismiss(tab: Tab) {
    if (!this.session) return;
    this.tabs = this.tabs.filter(
      ({ repository, number }) =>
        tab.repository !== repository || tab.number !== number,
    );
    this.saveTabs();
    if (
      this.parent.repository !== tab.repository ||
      this.parent.number !== tab.number
    )
      return;
    const next = this.tabs.at(-1);
    this.parent.openGithubResource(
      next?.repository ?? tab.repository,
      next?.number ?? null,
    );
  }

  @actionBound handleShortcut(event: KeyboardEvent) {
    if (
      event.key.toLowerCase() !== 'k' ||
      (!event.ctrlKey && !event.metaKey) ||
      document.querySelector('dialog[open]')
    )
      return;
    const input = this.input.current;
    if (!input) return;
    event.preventDefault();
    input.focus();
    input.select();
  }
}
