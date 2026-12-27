import { computed } from '@xmob/core';
import { githubFilesSource } from '@/shared/lib/repository-files/github';
import { createFilesQuery } from '@/shared/lib/repository-files/queries';
import {
  RepositorySearch,
  type RepositorySearchResult,
  type RepositorySearchScope,
  repositoryMatchTarget,
} from '@/shared/lib/repository-files/search';
import { requestFileSelection } from '@/shared/lib/repository-files/selection';
import { GithubWorkspacePart } from '../workspace-part';
import type { GithubNavigation } from './inbox';

export class GithubPaletteRepositorySearch extends GithubWorkspacePart {
  private readonly defaultBranch;
  readonly search;

  constructor(private readonly navigation: GithubNavigation) {
    super(navigation.parent);
    this.defaultBranch = createFilesQuery(
      this.options,
      'default-branch',
      () =>
        this.mode &&
        !this.waitingForReview &&
        !this.explicitRevision(this.mode).ref
          ? []
          : null,
      (source, _args, signal) =>
        source.loadDefaultBranch?.(signal) ?? Promise.resolve(null),
    );
    this.search = new RepositorySearch({
      ...this.options,
      mode: () => this.mode,
      term: () => this.navigation.draft,
      ref: (mode) => this.ref(mode),
    });
  }

  @computed
  private get waitingForReview() {
    return this.parent.number !== null && !this.parent.pullRequest.data;
  }

  @computed
  private get mode() {
    const { paletteOpen, paletteScope } = this.navigation;
    return paletteOpen && paletteScope !== 'requests' && this.available
      ? paletteScope
      : null;
  }

  @computed
  get available() {
    return Boolean(this.parent.repository && this.navigation.session);
  }

  @computed
  private get repository() {
    return (
      this.parent.pullRequest.data?.revision?.headRepository ??
      this.parent.repository
    );
  }

  @computed
  private get source() {
    const session = this.navigation.session;
    return session && this.repository
      ? githubFilesSource(session, this.repository)
      : null;
  }

  private readonly options = {
    source: () => this.source,
    abortSignal: this.parent.unmountSignal,
  };

  private explicitRevision(mode: RepositorySearchScope) {
    if (mode === 'content') return {};
    if (this.parent.githubRepository.isFiles) {
      const { branch, commit } = this.parent.globals.query.data;
      return { branch, commit, ref: commit || branch };
    }
    const pr =
      this.parent.number !== null ? this.parent.pullRequest.data : null;
    const branch = pr?.sourceBranch;
    const head = pr?.revision?.head;
    const commit = head && /^[a-f0-9]{40}$/i.test(head) ? head : undefined;
    return { branch, commit, ref: commit || branch };
  }

  private ref(mode: RepositorySearchScope) {
    return this.waitingForReview
      ? null
      : (this.explicitRevision(mode).ref ?? this.defaultBranch.data);
  }

  @computed
  get error() {
    return (
      this.parent.pullRequest.error?.message ??
      this.defaultBranch.error?.message ??
      this.search.error
    );
  }

  async openResult(result: RepositorySearchResult) {
    const { session, draft, paletteScope } = this.navigation;
    const repository = this.repository;
    if (!session || !repository || paletteScope === 'requests') return;
    const [owner, repo] = repository.split('/');
    const { branch, commit } = this.explicitRevision(paletteScope);
    const ref = this.ref(paletteScope);
    if (!ref || !owner || !repo) return;
    this.navigation.dialog.current?.close();
    this.navigation.rememberReview();
    const { routes, query } = this.parent.globals;
    await routes.forgeRepository.open(
      { connectionId: session.id, owner, repo },
      {
        mergeQuery: false,
        query: {
          view: 'files',
          branch: commit ? branch : ref,
          commit,
          file: result.path,
        },
      },
    );
    requestFileSelection(query, {
      account: session.id,
      repository,
      path: result.path,
      target: repositoryMatchTarget(result, draft),
    });
  }
}
