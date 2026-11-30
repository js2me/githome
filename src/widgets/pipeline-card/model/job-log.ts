import { actionBound, computed, observable, reaction } from 'mobx';
import type { ViewModelParams } from 'mobx-view-model';
import { isPipelineActive } from '@/entities/gitlab-pipelines';
import { CloudRequestError } from '@/shared/api/forge/cloud-client';
import { GitLabApiError } from '@/shared/api/gitlab/client';
import { createPipelineJobTraceQuery } from '@/shared/api/gitlab/queries/pipelines';
import { t } from '@/shared/lib/i18n';
import { createScopedQuery } from '@/shared/lib/query/create-scoped-query';
import { VM } from '@/shared/lib/view-models/vm';
import type { Globals } from '@/shared/model/globals';
import { formatJobTrace } from './format-job-trace';

const isAccessError = (error: unknown) =>
  (error instanceof GitLabApiError || error instanceof CloudRequestError) &&
  (error.status === 401 || error.status === 403);

export interface JobLogSource {
  key: readonly unknown[];
  load: (jobId: number, signal: AbortSignal) => Promise<string>;
}

interface JobLogProps {
  projectId?: number;
  source?: JobLogSource;
  jobId: number;
  status: string;
  name: string;
}

export class JobLogVM extends VM<JobLogProps> {
  readonly trace;
  private observer?: MutationObserver;
  private follow?: boolean;
  @observable accessor filter = '';

  @actionBound
  setFilter(value: string) {
    this.filter = value;
  }

  @computed
  get visibleText() {
    const needle = this.filter.trim().toLowerCase();
    if (!needle) return this.text;
    return this.text
      .split('\n')
      .filter((line) => line.toLowerCase().includes(needle))
      .join('\n');
  }

  @actionBound
  attachOutput(element: HTMLPreElement | null) {
    this.observer?.disconnect();
    this.observer = undefined;
    if (!element) return;

    const scroll = () => {
      if (this.follow ?? this.isLive) element.scrollTop = element.scrollHeight;
    };
    scroll();
    this.observer = new MutationObserver(scroll);
    this.observer.observe(element, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  }

  @actionBound
  trackScroll(element: HTMLPreElement) {
    this.follow =
      element.scrollHeight - element.scrollTop - element.clientHeight < 16;
  }

  @actionBound
  refresh() {
    if (!this.trace.isFetching) void this.trace.refetch();
  }

  constructor(globals: Globals, params: ViewModelParams<JobLogProps>) {
    super(globals, params);
    this.trace = this.payload.source
      ? createScopedQuery({
          abortSignal: this.unmountSignal,
          scope: () =>
            this.payload.source && {
              source: this.payload.source,
              id: this.payload.jobId,
            },
          disabledKey: ['pipeline-job-log', null],
          queryKey: ({ source, id }) => [...source.key, id],
          queryFn: ({ source, id }, signal) => source.load(id, signal),
          queryOptions: {
            staleTime: 0,
            gcTime: 0,
            retry: false,
            refetchOnWindowFocus: false,
          },
        })
      : createPipelineJobTraceQuery({
          globals,
          abortSignal: this.unmountSignal,
          params: () =>
            this.payload.projectId === undefined
              ? false
              : {
                  projectId: this.payload.projectId,
                  jobId: this.payload.jobId,
                },
          queryOptions: {
            staleTime: 0,
            gcTime: 0,
            retry: false,
            refetchOnWindowFocus: false,
            refetchInterval: ({ state }) => {
              const error = state.error;
              if (isAccessError(error)) return false;
              return this.isLive
                ? error instanceof GitLabApiError && error.status === 429
                  ? Math.max(5000, error.retryAfterMs ?? 0)
                  : 5000
                : false;
            },
          },
        });
  }

  willMount() {
    reaction(
      () => this.payload.status,
      (status, previous) => {
        if (isPipelineActive(previous) !== isPipelineActive(status)) {
          // Fetch once at completion so the final lines are not missed.
          void this.trace.refetch();
        }
      },
      { signal: this.unmountSignal },
    );
  }

  @computed
  get isLive() {
    return isPipelineActive(this.payload.status);
  }

  @computed
  get isAutoRefreshing() {
    return (
      !this.payload.source && this.isLive && !isAccessError(this.trace.error)
    );
  }

  @computed
  get text() {
    return formatJobTrace(this.trace.data ?? '');
  }

  get errorMessage() {
    const error = this.trace.error;
    if (!error) return null;
    if (error instanceof GitLabApiError && error.status === 404) {
      return t('pipelines.jobLogUnavailable');
    }
    return error instanceof Error
      ? error.message
      : t('pipelines.couldNotLoadTheLog');
  }
}
