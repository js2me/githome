import { actionBound, computed, observable } from 'mobx';
import { createRef } from 'yummies/mobx';
import { parseGithubResource } from '@/shared/api/github/workspace/navigation/inbox';
import { forgeKey } from '@/shared/lib/forge/keys';
import {
  createForgeAccountQuery,
  createForgeList,
} from '@/shared/lib/forge/queries';
import { WorkbenchPickerModel } from '@/shared/ui/workbench/model/picker';
import { WorkbenchTabFocus } from '@/shared/ui/workbench/model/tab-focus';
import { GithubWorkspacePart } from '../workspace-part';
import { GithubReviewTab } from './review-tab';

export interface GithubTab {
  repository: string;
  number: number;
  title: string;
}

export class GithubNavigation extends GithubWorkspacePart {
  readonly picker = new WorkbenchPickerModel();
  readonly tabFocus = new WorkbenchTabFocus();
  readonly dialog = createRef<HTMLDialogElement>();
  readonly input = createRef<HTMLInputElement>();
  @observable accessor mode: 'review' | 'mine' = 'review';
  @observable accessor search = '';
  @observable accessor draft = '';
  @observable accessor tabs: GithubTab[] = [];

  private readonly reviews = new Map<string, GithubReviewTab>();

  private key(repository: string, number: number) {
    return `${repository.toLowerCase()}#${number}`;
  }

  @computed get activeReview() {
    const { repository, number } = this.parent;
    if (!repository || number === null) return null;
    const key = this.key(repository, number);
    let review = this.reviews.get(key);
    if (!review) {
      review = new GithubReviewTab(`${this.session?.id}:${key}`);
      this.reviews.set(key, review);
    }
    return review;
  }

  rememberReview() {
    const review = this.activeReview;
    if (!review) return;
    review.scroll.rememberForSwitch();
    review.mobileFiles.close();
    review.commit = this.parent.globals.query.data.commit ?? null;
  }

  @actionBound openHome() {
    this.rememberReview();
    void this.parent.globals.routes.home.open();
  }

  @actionBound openPalette() {
    this.dialog.current?.showModal();
    this.input.current?.select();
  }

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
    this.dialog.current?.close();
    if (resource) {
      this.parent.openGithubResource(resource.repository, resource.number);
      this.draft = '';
    } else {
      this.search = value;
      if (this.parent.repository) this.openHome();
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
      this.tabs = tabs.filter(
        (tab): tab is GithubTab =>
          typeof tab?.title === 'string' &&
          typeof tab.repository === 'string' &&
          Number.isSafeInteger(tab.number) &&
          tab.number > 0 &&
          Boolean(parseGithubResource(`${tab.repository}#${tab.number}`)),
      );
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

  @actionBound syncTab(tab: GithubTab | null) {
    if (!this.session || !tab) return;
    const key = this.key(tab.repository, tab.number);
    const index = this.tabs.findIndex(
      (item) => this.key(item.repository, item.number) === key,
    );
    if (index >= 0) this.tabs[index] = tab;
    else {
      this.tabs = [...this.tabs, tab];
    }
    this.saveTabs();
  }

  isCurrent(tab: GithubTab) {
    return (
      this.parent.repository?.toLowerCase() === tab.repository.toLowerCase() &&
      this.parent.number === tab.number
    );
  }

  @actionBound select(tab: GithubTab) {
    if (this.isCurrent(tab)) return;
    this.parent.openGithubResource(
      tab.repository,
      tab.number,
      this.reviews.get(this.key(tab.repository, tab.number))?.commit,
    );
  }

  @actionBound dismiss(tab: GithubTab) {
    if (!this.session) return;
    const index = this.tabs.indexOf(tab);
    if (index < 0) return;
    this.tabs = this.tabs.filter((item) => item !== tab);
    this.saveTabs();
    if (this.isCurrent(tab)) {
      const next = this.tabs[index] ?? this.tabs.at(-1);
      if (next) this.select(next);
      else this.openHome();
    }
    this.reviews.delete(this.key(tab.repository, tab.number));
  }

  @actionBound handleShortcut(event: KeyboardEvent) {
    if (
      event.key.toLowerCase() !== 'k' ||
      (!event.ctrlKey && !event.metaKey) ||
      document.querySelector('dialog[open]')
    )
      return;
    event.preventDefault();
    this.openPalette();
  }
}
