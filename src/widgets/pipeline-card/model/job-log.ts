import { actionBound, computed, observable, reaction } from '@xmob/core';
import type { ViewModelParams } from 'mobx-view-model';
import { isPipelineActive } from '@/entities/gitlab-pipelines/model/is-pipeline-active';
import { CloudRequestError } from '@/shared/api/forge/cloud-client';
import { GitLabApiError } from '@/shared/api/gitlab/client';
import { createPipelineJobTraceQuery } from '@/shared/api/gitlab/queries/pipelines';
import { t } from '@/shared/lib/i18n';
import { createScopedQuery } from '@/shared/lib/query/create-scoped-query';
import type { ElementRef } from '@/shared/lib/solid/dom';
import { VM } from '@/shared/lib/view-models/vm';
import type { Globals } from '@/shared/model/globals';
import { formatJobTrace } from './format-job-trace';
import { JobLogDiscussion } from './job-ai/discussion';
import type { JobAiInput } from './job-ai/target';
import { parseJobTrace, type TraceSection } from './job-trace/parse';
import { findPushedImage } from './job-trace/pushed-image';
import { selectTraceLines, traceSearch } from './job-trace/select-lines';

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
  dialogFilterRef?: ElementRef<HTMLInputElement>;
  aiJob?: JobAiInput;
}
export class JobLogVM extends VM<JobLogProps> {
  readonly trace;
  readonly discussion = new JobLogDiscussion(this);
  private readonly collapsed = observable.map<string, boolean>();
  private follow?: boolean;
  private lastAutoScrollTop?: number;
  private output?: HTMLElement;
  private observer?: MutationObserver;
  private resizeObserver?: ResizeObserver;
  @observable
  accessor filter = '';
  @actionBound
  setFilter(value: string) {
    this.filter = value;
  }
  @computed
  get lines() {
    return parseJobTrace(this.trace.data ?? '');
  }
  @computed
  get search() {
    return traceSearch(this.filter);
  }
  @computed
  get visibleLines() {
    return selectTraceLines(this.lines, this.search, this.isCollapsed);
  }
  isCollapsed = (section: TraceSection) =>
    this.collapsed.get(section.id) ?? section.collapsed;
  @actionBound
  toggleSection(section: TraceSection) {
    this.collapsed.set(section.id, !this.isCollapsed(section));
  }
  @actionBound
  attachOutput(element: HTMLDivElement | null) {
    this.observer?.disconnect();
    this.observer = undefined;
    this.resizeObserver?.disconnect();
    this.resizeObserver = undefined;
    this.lastAutoScrollTop = undefined;
    this.output = element ?? undefined;
    if (!element) return;
    let lastLines = this.lines;
    let wasFiltering = !!this.search;
    if (!wasFiltering) this.followOutput(element);
    if (this.payload.dialogFilterRef) {
      // Opening the dialog or wrapping its controls can resize the output.
      this.resizeObserver = new ResizeObserver(() => {
        if (!this.search) this.followOutput(element);
      });
      this.resizeObserver.observe(element);
    }
    this.observer = new MutationObserver(() => {
      const filtering = !!this.search;
      const lines = this.lines;
      if (!filtering && (lastLines !== lines || wasFiltering)) {
        this.followOutput(element);
      }
      lastLines = lines;
      wasFiltering = filtering;
    });
    this.observer.observe(element, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  }
  private followOutput(element: HTMLElement) {
    const shouldFollow =
      this.follow ?? (Boolean(this.payload.dialogFilterRef) || this.isLive);
    // Keep following through the final refetch when the job finishes.
    if (shouldFollow) {
      this.follow = true;
      element.scrollTop = element.scrollHeight;
      this.lastAutoScrollTop = element.scrollTop;
    }
  }
  trackScroll(element: HTMLElement) {
    if (element.scrollTop === this.lastAutoScrollTop) return;
    this.lastAutoScrollTop = undefined;
    if (!this.search) {
      this.follow =
        element.scrollHeight - element.scrollTop - element.clientHeight < 16;
    }
  }
  jumpTo(end: boolean) {
    const element = this.output;
    if (!element) return;
    if (!this.search) this.follow = end;
    element.scrollTop = end ? element.scrollHeight : 0;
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
      {
        signal: this.unmountSignal,
      },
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
  @computed
  get pushedImage() {
    return findPushedImage(this.text);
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
