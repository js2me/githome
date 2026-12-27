import { computed } from '@xmob/core';
import { createMergeRequestDetailQuery } from '@/shared/api/gitlab/queries/merge-requests/detail';
import { createProjectQuery } from '@/shared/api/gitlab/queries/projects';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import { gitlabFilesSource } from '@/shared/lib/repository-files/gitlab';
import {
  RepositorySearch,
  type RepositorySearchResult,
  type RepositorySearchScope,
  repositoryMatchTarget,
} from '@/shared/lib/repository-files/search';
import { requestFileSelection } from '@/shared/lib/repository-files/selection';
import type { LayoutVM } from '../vm';

export class PaletteRepositorySearch {
  readonly searches: Readonly<Record<RepositorySearchScope, RepositorySearch>>;
  private readonly request;
  private readonly project;

  constructor(
    private readonly layout: LayoutVM,
    signal: AbortSignal,
    includes: (scope: RepositorySearchScope) => boolean,
    private readonly term: () => string,
  ) {
    const globals = layout.globals;
    const active = () =>
      this.available &&
      term().trim().length >= 2 &&
      (includes('files') || includes('content'));
    this.request = createMergeRequestDetailQuery({
      globals,
      abortSignal: signal,
      queryOptions: { staleTime: 10_000, retry: false },
      params: () => {
        const projectId = this.projectId;
        const mergeRequestIid = layout.mergeRequestIid;
        return active() &&
          projectId &&
          layout.isMergeRequestDetailOpen &&
          mergeRequestIid
          ? { projectId, mergeRequestIid }
          : null;
      },
    });
    this.project = createProjectQuery({
      globals,
      abortSignal: signal,
      params: () => {
        const projectId = this.projectId;
        return active() &&
          projectId &&
          !layout.isMergeRequestDetailOpen &&
          !this.fileRevision.ref &&
          !layout.repository?.default_branch
          ? { projectId }
          : null;
      },
    });
    const createSearch = (scope: RepositorySearchScope) =>
      new RepositorySearch({
        source: () => this.source,
        abortSignal: signal,
        mode: () => (this.available && includes(scope) ? scope : null),
        term,
        ref: () => this.ref,
      });
    this.searches = {
      files: createSearch('files'),
      content: createSearch('content'),
    };
  }

  @computed
  private get projectId() {
    const { repository } = this.layout.globals.routes;
    return repository.isOpened || repository.hasOpenedChildren
      ? this.layout.projectId
      : null;
  }

  @computed
  get available() {
    return Boolean(
      this.projectId && this.layout.globals.stores.settings.activeConnection,
    );
  }

  @computed
  private get searchProjectId() {
    return this.layout.isMergeRequestDetailOpen
      ? (this.request.data?.source_project_id ?? this.projectId)
      : this.projectId;
  }

  @computed
  private get source() {
    const { activeConnection } = this.layout.globals.stores.settings;
    return activeConnection && this.searchProjectId
      ? gitlabFilesSource(activeConnection, this.searchProjectId)
      : null;
  }

  @computed
  private get fileRevision() {
    const { routes, query } = this.layout.globals;
    const { branch, commit } = routes.files.isOpened ? query.data : {};
    return { branch, commit, ref: commit || branch };
  }

  @computed
  private get ref() {
    return this.layout.isMergeRequestDetailOpen
      ? this.request.data?.source_branch
      : (this.fileRevision.ref ??
          this.layout.repository?.default_branch ??
          this.project.data?.default_branch);
  }

  @computed
  private get contextError() {
    return this.request.error?.message ?? this.project.error?.message;
  }

  @computed
  get loading() {
    return (
      !this.contextError &&
      Object.values(this.searches).some((search) => search.loading)
    );
  }

  errorFor(scope?: RepositorySearchScope) {
    return (
      this.contextError ??
      (scope
        ? this.searches[scope].error
        : (this.searches.files.error ?? this.searches.content.error))
    );
  }

  async openResult(result: RepositorySearchResult) {
    const { routes, stores, query, navigation } = this.layout.globals;
    const { activeConnection } = stores.settings;
    const projectId = this.searchProjectId;
    if (!activeConnection || !projectId || !this.ref) return;
    const { branch, commit } = this.fileRevision;
    const sourceIsCurrentProject = projectId === this.projectId;
    const fromMr = sourceIsCurrentProject
      ? this.layout.isMergeRequestDetailOpen
        ? this.layout.mergeRequestIid?.toString()
        : routes.files.isOpened
          ? query.data.fromMr
          : undefined
      : undefined;
    navigation.mergeRequests.rememberReviewPosition();
    const target = repositoryMatchTarget(result, this.term());
    await routes.files.open(
      { projectId },
      {
        mergeQuery: false,
        query: {
          ...accountQuery(activeConnection.id),
          file: result.path,
          branch: commit ? branch : this.ref,
          commit,
          fromMr,
          fromMrVersion:
            fromMr && routes.files.isOpened
              ? query.data.fromMrVersion
              : undefined,
        },
      },
    );
    requestFileSelection(query, {
      account: activeConnection.id,
      repository: projectId,
      path: result.path,
      target,
    });
  }
}
