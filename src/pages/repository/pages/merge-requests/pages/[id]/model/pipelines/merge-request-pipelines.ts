import { actionBound, computed, observable } from '@xmob/core';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';
import { pipelineProjectPath } from '@/shared/api/gitlab/endpoints/merge-requests/environments/environment-links';
import {
  createBranchPipelinesQuery,
  createMergeRequestPipelinesQuery,
  createPipelineStageSummaryQuery,
} from '@/shared/api/gitlab/queries/pipelines';
import {
  isReadUnavailable,
  isTransportError,
} from '@/shared/lib/query/transport-error';
import { MergeRequestEnvironments } from './merge-request-environments';
import {
  mergeRequestHeadSha,
  pipelineHistory,
  pipelineSelectionKey,
  type SelectedPipeline,
  selectPipelines,
} from './select-pipelines';

interface Options {
  globals: Workspace;
  abortSignal: AbortSignal;
  projectPath: () => string;
  target: () => { projectId: number; mr: GitLabMergeRequestDC } | null;
}

const polling = { refetchInterval: 15_000, staleTime: 5000, retry: false };

export class MergeRequestPipelines {
  private readonly mrRuns;
  private readonly branchRuns;
  private readonly stageQueries;
  readonly environments;
  @observable private accessor selection: {
    scope: string;
    item: SelectedPipeline;
  } | null = null;

  @computed
  private get scope() {
    const target = this.options.target();
    const connection = this.options.globals.stores.settings.activeConnection;
    return target && connection
      ? `${connection.id}/${connection.credentialsRevision}/${target.projectId}/${target.mr.iid}`
      : null;
  }

  constructor(private readonly options: Options) {
    const { globals, abortSignal, target } = options;
    this.mrRuns = createMergeRequestPipelinesQuery({
      globals,
      abortSignal,
      params: () => {
        const context = target();
        return (
          context && {
            projectId: context.projectId,
            iid: context.mr.iid,
          }
        );
      },
      queryOptions: polling,
    });
    this.branchRuns = createBranchPipelinesQuery({
      globals,
      abortSignal,
      params: () => {
        const context = target();
        if (!context) return false;
        const { mr } = context;
        const projectId =
          mr.source_project_id === undefined
            ? context.projectId
            : mr.source_project_id;
        const sha = mergeRequestHeadSha(mr);
        if (!projectId || !sha || !mr.source_branch) return false;
        return { projectId, ref: mr.source_branch, sha };
      },
      queryOptions: polling,
    });
    this.stageQueries = [0, 1].map((index) =>
      createPipelineStageSummaryQuery({
        globals,
        abortSignal,
        params: () => {
          const card = this.visibleCards[index];
          const connection = globals.stores.settings.activeConnection;
          if (!card || !connection) return null;
          const projectPath =
            card.projectId === target()?.projectId
              ? options.projectPath()
              : pipelineProjectPath(
                  connection.gitlabUrl,
                  card.pipeline.web_url,
                );
          return projectPath
            ? { projectPath, pipelineId: card.pipeline.id }
            : null;
        },
      }),
    );
    this.environments = new MergeRequestEnvironments({
      globals,
      abortSignal,
      context: target,
      currentPipeline: () => this.environmentPipeline,
      projectPath: options.projectPath,
      refreshPipelines: this.refresh,
    });
  }

  @computed
  get cards() {
    const context = this.options.target();
    return context
      ? selectPipelines(
          context.mr,
          context.projectId,
          this.loadedMrRuns,
          this.branchRuns.data ?? [],
        )
      : [];
  }

  @computed
  get visibleCards() {
    return this.cards.length ? this.cards : this.history.slice(0, 1);
  }

  @computed
  get environmentPipeline() {
    const mr = this.options.target()?.mr;
    if (!mr) return undefined;
    const candidates = mr.state === 'merged' ? this.visibleCards : this.cards;
    return (
      candidates.find(({ pipeline }) => pipeline.id === mr.head_pipeline?.id) ??
      candidates[0]
    );
  }

  stageSummaryFor(card: SelectedPipeline) {
    const key = pipelineSelectionKey(card);
    const index = this.visibleCards.findIndex(
      (entry) => pipelineSelectionKey(entry) === key,
    );
    return this.stageQueries[index]?.data;
  }

  @computed
  private get loadedMrRuns() {
    return this.mrRuns.data?.pages.flatMap(({ items }) => items) ?? [];
  }

  @computed
  get history() {
    const context = this.options.target();
    if (!context) return [];
    return pipelineHistory(
      context.projectId,
      this.loadedMrRuns,
      this.cards,
      this.branchRuns.data ?? [],
    );
  }

  @computed
  get selected() {
    if (!this.selection || this.selection.scope !== this.scope) return null;
    const key = pipelineSelectionKey(this.selection.item);
    return (
      this.history.find((item) => pipelineSelectionKey(item) === key) ??
      this.selection.item
    );
  }

  @computed
  get historyLoading() {
    return this.mrRuns.isLoading || this.branchRuns.isLoading;
  }

  @computed
  get refreshing() {
    return this.mrRuns.isFetching || this.branchRuns.isFetching;
  }

  @computed
  get hasMore() {
    return this.mrRuns.hasNextPage;
  }

  @actionBound
  open(item: SelectedPipeline) {
    if (this.scope) this.selection = { scope: this.scope, item };
  }

  @actionBound
  openPreferred() {
    const pipeline =
      this.cards.find(({ kind }) => kind === 'mr') ??
      this.cards.find(({ kind }) => kind === 'branch') ??
      this.visibleCards[0];
    if (pipeline) this.open(pipeline);
  }

  @actionBound
  close() {
    this.selection = null;
  }

  @actionBound
  loadMore() {
    if (this.hasMore && !this.mrRuns.isFetching)
      void this.mrRuns.fetchNextPage();
  }

  @actionBound
  refresh() {
    void this.mrRuns.refetch();
    const context = this.options.target();
    if (
      context &&
      context.mr.source_project_id !== null &&
      context.mr.source_branch &&
      mergeRequestHeadSha(context.mr)
    ) {
      void this.branchRuns.refetch();
    }
  }

  @computed
  get hasError() {
    return [this.mrRuns, this.branchRuns].some(
      ({ error }) => error && !isTransportError(error),
    );
  }

  @computed
  get unavailable() {
    return [this.mrRuns, this.branchRuns].some(
      (query) => !query.data && isReadUnavailable(query),
    );
  }
}
