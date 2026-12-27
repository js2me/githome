import { actionBound, computed, observable } from '@xmob/core';
import { createRef } from 'yummies/mobx';
import {
  isForgePullRequestNavItem,
  selectWorkspaceTab,
} from '@/features/workspace-navigation/model/workspace-tab';
import { parseGithubResource } from '@/shared/api/github/workspace/navigation/inbox';
import { forgeKey } from '@/shared/lib/forge/keys';
import {
  createForgeAccountQuery,
  createForgeList,
} from '@/shared/lib/forge/queries';
import { t } from '@/shared/lib/i18n';
import { appStorage } from '@/shared/lib/storage';
import { GithubWorkspacePart } from '../workspace-part';
import { GithubPaletteRepositorySearch } from './repository-search';
import { GithubReviewTab } from './review-tab';

export type GithubPaletteScope = 'requests' | 'files' | 'content';

type InboxMode = 'review' | 'mine';

const inboxModeKey = appStorage.key<InboxMode>('github-inbox-mode', 'review');

export class GithubNavigation extends GithubWorkspacePart {
  readonly dialog = createRef<HTMLDialogElement>();
  readonly input = createRef<HTMLInputElement>();
  @observable accessor search = '';
  @observable accessor draft = '';
  @observable private accessor paletteSelection = '';
  @observable accessor paletteScope: GithubPaletteScope = 'requests';
  @observable accessor paletteOpen = false;
  readonly repositorySearch = new GithubPaletteRepositorySearch(this);

  @computed get paletteScopes(): GithubPaletteScope[] {
    return this.repositorySearch.available
      ? ['requests', 'files', 'content']
      : ['requests'];
  }

  @actionBound setPaletteScope(scope: GithubPaletteScope) {
    if (!this.paletteScopes.includes(scope)) return;
    this.paletteScope = scope;
    this.paletteSelection = '';
  }

  @actionBound didClosePalette() {
    if (!this.dialog.current?.open) this.paletteOpen = false;
  }

  @observable accessor repositoryFilter = '';
  @observable accessor repositoryCategory = 'all';

  @computed get mode(): InboxMode {
    return inboxModeKey.value === 'mine' ? 'mine' : 'review';
  }

  @computed get recentRequests() {
    return this.parent.globals.stores.navTree.items
      .filter(isForgePullRequestNavItem)
      .filter(({ payload }) => payload.connectionId === this.session?.id)
      .sort(
        (a, b) => (b.payload.lastOpenedAt ?? 0) - (a.payload.lastOpenedAt ?? 0),
      )
      .slice(0, 5);
  }

  @computed get loadedRepositories() {
    const items =
      this.parent.repositories.data?.pages.flatMap((page) => page.items) ?? [];
    return [...new Map(items.map((item) => [item.id, item])).values()];
  }

  @computed get personalRepositories() {
    const owner = this.account.data?.username?.toLowerCase();
    return owner
      ? this.loadedRepositories.filter(
          ({ path }) => path.split('/')[0].toLowerCase() === owner,
        )
      : [];
  }

  @computed get visibleRepositories() {
    const repositories =
      this.repositoryCategory === 'personal'
        ? this.personalRepositories
        : this.loadedRepositories;
    const filter = this.repositoryFilter.trim().toLowerCase();
    return filter
      ? repositories.filter(
          ({ name, path }) =>
            name.toLowerCase().includes(filter) ||
            path.toLowerCase().includes(filter),
        )
      : repositories;
  }

  @actionBound setRepositoryFilter(value: string) {
    this.repositoryFilter = value;
  }

  @actionBound setRepositoryCategory(value: string) {
    this.repositoryCategory = value;
  }

  @computed get canSubmit() {
    return Boolean(this.draft.trim());
  }

  @computed get activeReview() {
    const forge = this.parent.globals.navigation.forge;
    const target = forge.target;
    if (!this.session || target?.connectionId !== this.session.id) return null;
    return forge.reviewFor(target, () => new GithubReviewTab());
  }

  rememberReview() {
    const review = this.activeReview;
    if (!review) return;
    review.scroll.rememberForSwitch();
    review.mobileFiles.close();
  }

  @actionBound openHome() {
    this.rememberReview();
    this.parent.globals.navigation.tabState.openHome();
  }

  @computed get paletteOptions() {
    if (this.paletteScope !== 'requests') {
      return this.repositorySearch.search.results.map((result, index) => ({
        id: `github-palette-file-${index}`,
        title: result.title,
        detail: result.snippet
          ? `${result.path} · ${result.snippet.trim()}`
          : result.path,
        recent: false,
        run: () => void this.repositorySearch.openResult(result),
      }));
    }
    const draft = this.draft.trim().toLowerCase();
    const recent = this.recentRequests.flatMap((item) => {
      const { owner, repo, number } = item.payload;
      const detail = `${owner}/${repo}#${number}`;
      const title = item.title || detail;
      const text = `${title} ${detail}`.toLowerCase();
      if (!draft.split(/\s+/).every((word) => text.includes(word))) return [];
      return [
        {
          id: `github-palette-recent-${encodeURIComponent(item.id)}`,
          title,
          detail,
          recent: true,
          run: () => {
            this.dialog.current?.close();
            this.rememberReview();
            selectWorkspaceTab(this.parent.globals, item);
          },
        },
      ];
    });
    return draft
      ? [
          {
            id: 'github-palette-submit',
            title: t('forge.go'),
            detail: this.draft.trim(),
            recent: false,
            run: this.submit,
          },
          ...recent,
        ]
      : recent;
  }

  @computed get currentPaletteOption() {
    return (
      this.paletteOptions.find(({ id }) => id === this.paletteSelection) ??
      this.paletteOptions[0]
    );
  }

  @actionBound movePaletteSelection(direction: -1 | 1) {
    const items = this.paletteOptions;
    if (!items.length || !this.currentPaletteOption) return;
    const index =
      (items.indexOf(this.currentPaletteOption) + direction + items.length) %
      items.length;
    this.paletteSelection = items[index].id;
  }

  revealPaletteOption(option: HTMLButtonElement | null) {
    option?.scrollIntoView({ block: 'nearest' });
  }

  @actionBound openPalette() {
    const dialog = this.dialog.current;
    if (!dialog || dialog.open) return;
    this.draft = '';
    this.paletteSelection = '';
    this.paletteScope = 'requests';
    this.paletteOpen = true;
    dialog.showModal();
    this.input.current?.focus();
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

  @actionBound setMode(value: InboxMode) {
    inboxModeKey.value = value;
  }
  @actionBound setDraft(value: string) {
    this.draft = value;
    this.paletteSelection = '';
    if (!value.trim()) this.search = '';
  }
  @actionBound submit() {
    const value = this.draft.trim();
    const resource = parseGithubResource(value);
    this.dialog.current?.close();
    if (resource) {
      this.parent.openGithubResource(resource.repository, resource.number);
      this.setDraft('');
    } else {
      this.search = value;
      if (this.parent.repository) this.openHome();
    }
  }

  @actionBound handleShortcut(event: KeyboardEvent) {
    if (
      event.code !== 'KeyK' ||
      (!event.ctrlKey && !event.metaKey) ||
      event.shiftKey ||
      event.altKey ||
      event.isComposing ||
      event.defaultPrevented
    )
      return;
    if (this.dialog.current?.open) {
      event.preventDefault();
      if (!event.repeat) this.dialog.current.close();
    } else if (!document.querySelector('dialog:modal')) {
      event.preventDefault();
      if (!event.repeat) this.openPalette();
    }
  }
}
