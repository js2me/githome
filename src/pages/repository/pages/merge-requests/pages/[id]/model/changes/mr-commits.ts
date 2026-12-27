import { actionBound, computed, observable } from '@xmob/core';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import { createMergeRequestCommitsQuery } from '@/shared/api/gitlab/queries/merge-requests/diff';
import { createCommitDiffQuery } from '@/shared/api/gitlab/queries/repository';
import { gitlabCommitFilesHref } from '@/shared/lib/navigation/links/commit-files';

export class MrCommits {
  @observable accessor enabled = false;
  readonly query;
  readonly diffQuery;

  constructor(
    private readonly globals: Workspace,
    abortSignal: AbortSignal,
    private readonly target: () => {
      projectId: number | null;
      iid: number | null;
      sourceProjectId?: number | null;
    },
  ) {
    this.query = createMergeRequestCommitsQuery({
      globals,
      abortSignal,
      params: () => {
        const { projectId, iid } = target();
        return (this.enabled || this.selectedId) && projectId && iid
          ? {
              projectId,
              iid,
            }
          : null;
      },
      queryOptions: { staleTime: 30_000 },
    });
    this.diffQuery = createCommitDiffQuery({
      globals,
      abortSignal,
      params: () => {
        const { projectId } = target();
        return projectId && this.selected
          ? {
              projectId,
              commitId: this.selected.id,
            }
          : null;
      },
      queryOptions: { staleTime: 60_000 },
    });
  }

  filesHref(sha: string) {
    const { projectId, sourceProjectId } = this.target();
    return gitlabCommitFilesHref(
      sourceProjectId ?? projectId,
      this.globals.stores.settings.activeId,
      sha,
    );
  }

  @computed
  get selectedId() {
    const { commit } = this.globals.query.data;
    return commit && /^[0-9a-f]{40,64}$/i.test(commit) ? commit : null;
  }

  @computed
  get items() {
    return this.query.data?.pages.flatMap(({ items }) => items) ?? [];
  }

  @computed
  get count() {
    const pages = this.query.data?.pages;
    const total = pages?.[0]?.total;
    if (total != null && Number.isSafeInteger(total) && total >= 0)
      return total;

    // A partially loaded list is not the total number of commits in the MR.
    const lastPage = pages?.at(-1);
    return lastPage && !lastPage.hasNextPage ? this.items.length : null;
  }

  @computed
  get selected() {
    return this.items.find(({ id }) => id === this.selectedId);
  }

  @computed
  get changes() {
    return this.diffQuery.data?.pages.flatMap(({ items }) => items) ?? [];
  }

  @actionBound
  load() {
    this.enabled = true;
  }

  @actionBound
  loadMore() {
    void this.query.fetchNextPage();
  }

  @actionBound
  loadMoreDiffs() {
    void this.diffQuery.fetchNextPage();
  }
}
