import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { isPipelineActive } from '@/entities/gitlab-pipelines/model/is-pipeline-active';
import type {
  GitLabPipelineSummaryDC,
  GitLabProjectDC,
} from '@/shared/api/gitlab/data-contracts';
import type { RepositoryTag } from '@/shared/api/gitlab/endpoints/versions/contracts';
import {
  createPipelineStageSummaryQuery,
  createTagPipelinesQuery,
} from '@/shared/api/gitlab/queries/pipelines';
import { gitlabCommitFilesHref } from '@/shared/lib/navigation/links/commit-files';
import { VM } from '@/shared/lib/view-models/vm';

type Props = {
  project: GitLabProjectDC;
  tag: RepositoryTag;
  variant: 'compact' | 'card';
};

export class TagPipelineVM extends VM<Props> {
  get commitFilesHref() {
    return gitlabCommitFilesHref(
      this.payload.project.id,
      this.globals.stores.settings.activeId,
      this.pipeline?.sha,
    );
  }

  @observable private accessor visible = false;
  @observable private accessor requested = false;
  @observableRef accessor selected: GitLabPipelineSummaryDC | undefined;
  private observer?: IntersectionObserver;

  readonly query = createTagPipelinesQuery({
    globals: this.globals,
    abortSignal: this.unmountSignal,
    params: () => {
      const { project, tag, variant } = this.payload;
      return (
        (variant === 'card' || this.requested) && {
          projectId: project.id,
          ref: tag.name,
          sha: tag.commit.id,
        }
      );
    },
    queryOptions: () => ({
      staleTime: 30_000,
      retry: false,
      refetchInterval:
        this.payload.variant === 'card' || this.visible
          ? ({ state }) => {
              const [latest] =
                (state.data as GitLabPipelineSummaryDC[] | undefined) ?? [];
              return latest &&
                (isPipelineActive(latest.status) || latest.status === 'manual')
                ? 15_000
                : false;
            }
          : false,
    }),
  });

  readonly stageSummary = createPipelineStageSummaryQuery({
    globals: this.globals,
    abortSignal: this.unmountSignal,
    params: () => {
      const { project, variant } = this.payload;
      const pipeline = this.pipeline;
      return variant === 'card' && pipeline && project.path_with_namespace
        ? { projectPath: project.path_with_namespace, pipelineId: pipeline.id }
        : null;
    },
  });

  get pipeline() {
    const { tag } = this.payload;
    return this.query.data?.find(
      (run) =>
        (run.ref === tag.name || run.ref === `refs/tags/${tag.name}`) &&
        (!tag.commit.id || run.sha === tag.commit.id),
    );
  }

  protected willMount() {
    this.unmountSignal.addEventListener(
      'abort',
      () => this.observer?.disconnect(),
      { once: true },
    );
  }

  readonly bindIndicator = (node: HTMLDivElement | null) => {
    this.observer?.disconnect();
    this.observer = undefined;
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      runInAction(() => {
        this.visible = true;
        this.requested = true;
      });
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (this.observer !== observer || !entry) return;
        runInAction(() => {
          this.visible = entry.isIntersecting;
          if (this.visible) this.requested = true;
        });
      },
      { rootMargin: '120px' },
    );
    this.observer = observer;
    observer.observe(node);
  };

  @actionBound
  open() {
    this.selected = this.pipeline;
  }

  @actionBound
  close() {
    this.selected = undefined;
  }

  readonly refresh = () => {
    void this.query.refetch();
  };
}
