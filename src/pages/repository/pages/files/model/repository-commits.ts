import { actionBound, computed, observable, reaction } from '@xmob/core';
import { createRef } from 'yummies/mobx';
import type { RepositoryCommit } from '@/shared/lib/repository-files/contracts';
import {
  createFilesCommitsQuery,
  type FilesQueryOptions,
  filesQueryStatus,
} from '@/shared/lib/repository-files/queries';

export interface RepositoryCommitsParams extends FilesQueryOptions {
  branchRef: () => string | null;
}

export class RepositoryCommitsModel {
  commitsQuery;
  readonly listContainer = createRef<HTMLDivElement>();
  @observable private accessor lastVisibleIndex: number | undefined;

  @observable accessor selectedCommitSha: string | null = null;

  constructor(private readonly params: RepositoryCommitsParams) {
    this.commitsQuery = createFilesCommitsQuery(params, params.branchRef);
    reaction(
      () =>
        this.listContainer.current &&
        this.canLoadMore &&
        this.lastVisibleIndex !== undefined &&
        this.lastVisibleIndex >= this.commits.length - 5,
      (nearEnd) => {
        if (nearEnd) this.loadMore();
      },
      { signal: params.abortSignal },
    );
  }

  @actionBound
  updateVisibleRange(index: number | undefined) {
    this.lastVisibleIndex = index;
  }

  @computed
  get commits() {
    return (this.commitsQuery.data?.pages ?? []).flatMap((page) => page.items);
  }

  @computed
  get ref() {
    return this.selectedCommitSha ?? this.params.branchRef();
  }

  @computed
  get isLoading() {
    return this.commitsQuery.isLoading || this.commitsQuery.isFetching;
  }

  @computed
  get isFetchingNextPage() {
    return this.commitsQuery.isFetchingNextPage;
  }

  @computed
  get status() {
    return filesQueryStatus(this.commitsQuery, 'files.couldNotLoadCommits');
  }

  @computed
  get canLoadMore() {
    return (
      this.commitsQuery.hasNextPage &&
      !this.commitsQuery.error &&
      !this.commitsQuery.isPaused &&
      !this.isLoading &&
      !this.isFetchingNextPage
    );
  }

  @computed
  get activeCommit() {
    if (this.selectedCommitSha) {
      return (
        this.commits.find((commit) => commit.id === this.selectedCommitSha) ??
        null
      );
    }

    return this.commits[0] ?? null;
  }

  isCommitSelected(commit: RepositoryCommit) {
    if (this.selectedCommitSha) {
      return commit.id === this.selectedCommitSha;
    }

    return this.commits[0]?.id === commit.id;
  }

  @actionBound
  selectCommit(commit: RepositoryCommit) {
    this.selectedCommitSha = commit.id;
  }

  @actionBound
  reset() {
    this.selectedCommitSha = null;
  }

  @actionBound
  loadMore() {
    if (!this.canLoadMore) {
      return;
    }

    void this.commitsQuery.fetchNextPage();
  }
}
