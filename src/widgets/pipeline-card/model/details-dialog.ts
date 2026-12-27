import { actionBound, computed, observable, reaction } from '@xmob/core';
import type { ViewModelParams } from 'mobx-view-model';
import type { JSX } from 'solid-js';
import { createRef } from 'yummies/mobx';
import { isPipelineActive } from '@/entities/gitlab-pipelines/model/is-pipeline-active';
import type { PipelineJobAction } from '@/entities/gitlab-pipelines/model/pipeline-job-action';
import { BackgroundJobPlays } from '@/entities/gitlab-pipelines/model/scheduling/background-job-plays';
import {
  canSchedulePlay,
  playScope,
  scheduledJobPlays,
} from '@/entities/gitlab-pipelines/model/scheduling/scheduled-job-plays';
import { hasBackgroundPlays } from '@/entities/gitlab-pipelines/model/scheduling/transport';
import type {
  GitLabJobDC,
  GitLabPipelineRelationDC,
} from '@/shared/api/gitlab/data-contracts';
import {
  createPipelineTestReportSummaryQuery,
  refreshPipelineTestReport,
} from '@/shared/api/gitlab/queries/pipeline-test-reports';
import {
  createPipelineGraphMetadataQuery,
  createPipelineJobHistoryQuery,
  createPipelineStageOrderQuery,
} from '@/shared/api/gitlab/queries/pipelines';
import { ClipboardFeedback } from '@/shared/lib/clipboard-feedback';
import { getLocale } from '@/shared/lib/i18n';
import { VM } from '@/shared/lib/view-models/vm';
import type { Globals } from '@/shared/model/globals';
import {
  groupPipelineStages,
  mergePipelineGraphJobs,
  mergePipelineJobHistory,
  pipelineDependencyLayout,
} from './graph/graph-layout';
import type { JobLogSource } from './job-log';
import { RelatedPipelineRun } from './related-run';
export type PipelineDetailsTab = 'pipeline' | 'jobs' | 'failed' | 'tests';
interface PipelineDetailsDialogProps {
  projectId?: number;
  jobLogSource?: JobLogSource;
  projectPath?: string;
  pipelineId: number;
  linkedJobId?: number;
  onLinkedJobClose?: () => void;
  pipeline?: {
    status?: string;
    ref?: string;
    web_url?: string;
    sha?: string;
  };
  kindLabel?: string;
  manager?: {
    heading: string;
    history: JSX.Element;
  };
  jobs: readonly GitLabJobDC[];
  loading: boolean;
  error?: string | null;
  description?: JSX.Element;
  actions?: JSX.Element;
  moreJobs?: JSX.Element;
  jobControls?: {
    allowStatusFallback?: boolean;
    blocked?: boolean;
    pendingAction: (jobId: number) => PipelineJobAction | undefined;
    run: (jobs: readonly GitLabJobDC[]) => Promise<void>;
  };
  onRefresh: () => void;
  refreshing: boolean;
  onClose: () => void;
}
export class PipelineDetailsDialogVM extends VM<PipelineDetailsDialogProps> {
  private managerTrigger?: HTMLElement;
  readonly dialog = createRef<HTMLDialogElement>({
    onChange: (dialog, previous) => {
      if (previous?.classList.contains('pipeline-manager'))
        delete previous.ownerDocument.body.dataset.pipelineManagerOpen;
      if (dialog && this.payload.manager) {
        const { activeElement, body } = dialog.ownerDocument;
        if (activeElement instanceof HTMLElement)
          this.managerTrigger = activeElement;
        body.dataset.pipelineManagerOpen = '';
      }
    },
  });
  readonly contents = createRef<HTMLDivElement>();
  readonly closeButton = createRef<HTMLButtonElement>();
  readonly jobCloseButton = createRef<HTMLButtonElement>();
  readonly jobLogFilter = createRef<HTMLInputElement>({
    onSet: (input) => {
      if (
        this.jobDialog.current?.open &&
        input.ownerDocument.activeElement === this.jobCloseButton.current
      )
        this.focusJobFilter(input);
    },
  });
  readonly jobDialog = createRef<HTMLDialogElement>({
    onSet: (dialog) => {
      dialog.showModal();
      // Solid attaches the dialog ref before the controls inside it.
      queueMicrotask(() => {
        if (!dialog.open || this.jobDialog.current !== dialog) return;
        if (!this.focusJobFilter(this.jobLogFilter.current))
          this.jobCloseButton.current?.focus({ preventScroll: true });
      });
    },
  });
  readonly clipboard = new ClipboardFeedback(this.unmountSignal);
  readonly stageOrder;
  readonly graphMetadata;
  readonly testReportSummary;
  readonly jobHistory;
  readonly related: RelatedPipelineRun;
  readonly backgroundPlays: BackgroundJobPlays;
  @observable
  private accessor selectedJobId: number | null = null;
  @observable
  private accessor selectedAttemptId: number | null = null;
  @observable
  accessor tab: PipelineDetailsTab = 'pipeline';
  @observable
  accessor graphView: 'stage' | 'dependencies' = 'stage';
  @observable
  accessor showDependencies = false;
  @observable
  accessor jobSearch = '';
  @observable
  accessor jobStatus = '';
  @computed
  get pipelineId() {
    return this.related.target?.id ?? this.payload.pipelineId;
  }
  @computed
  get projectId() {
    return this.related.target
      ? this.related.projectId
      : this.payload.projectId;
  }
  @computed
  get projectPath() {
    return this.related.target
      ? this.related.projectPath
      : this.payload.projectPath;
  }
  @computed
  get pipeline() {
    return this.related.target ? this.related.pipeline : this.payload.pipeline;
  }
  @computed
  get runKey() {
    return `${this.globals.stores.settings.activeId}/${this.projectId}/${this.pipelineId}`;
  }
  @computed
  get jobs(): readonly GitLabJobDC[] {
    const jobs = this.related.target ? this.related.jobs : this.payload.jobs;
    return mergePipelineGraphJobs(jobs, this.graphMetadata.data);
  }
  @computed
  get allJobs() {
    return mergePipelineJobHistory(this.jobs, this.jobHistory.data ?? []);
  }
  @computed
  get upstream() {
    return this.graphMetadata.data?.upstream;
  }
  @computed
  get downstream() {
    return this.jobs.flatMap(({ name, downstream_pipeline }) =>
      downstream_pipeline
        ? [
            {
              name,
              pipeline: downstream_pipeline,
            },
          ]
        : [],
    );
  }
  @computed
  get failedJobs() {
    return this.jobs.filter(
      ({ status, kind }) =>
        status === 'failed' && (kind == null || kind === 'build'),
    );
  }
  @computed
  get jobFixPrompt() {
    if (this.failedJobs.length !== 1) return undefined;
    const [job] = this.failedJobs;
    const prompt = `Fix the failing CI job "${job.name}". Run relevant local checks, then commit only the fix and push it to the remote source branch for this CI run. Confirm the push succeeded, or report what blocked it.`;
    const url = job.web_url || this.pipeline?.web_url;
    return url ? `${prompt}\n${url}` : `${prompt} (Job #${job.id})`;
  }
  @computed
  get jobsCount() {
    return this.graphMetadata.data?.totalJobs ?? this.allJobs.length;
  }
  @computed
  private get shouldLoadJobHistory() {
    return (
      this.tab === 'jobs' ||
      this.selectedJobId !== null ||
      ((this.graphMetadata.isSuccess || this.graphMetadata.isError) &&
        this.graphMetadata.data?.totalJobs == null)
    );
  }
  @computed
  get tabJobs() {
    if (this.tab === 'jobs') return this.allJobs;
    if (this.tab === 'failed') return this.failedJobs;
    return this.jobs;
  }
  @computed
  get jobControls(): PipelineDetailsDialogProps['jobControls'] {
    if (this.related.target)
      return {
        allowStatusFallback: this.related.canManage,
        blocked: this.related.busy,
        pendingAction: this.related.pendingJobAction,
        run: this.runJobs,
      };
    const { jobControls } = this.payload;
    return (
      jobControls && {
        ...jobControls,
        run: this.runJobs,
      }
    );
  }
  @computed
  private get playTarget() {
    const settings = this.globals.stores.settings;
    const connection = settings.activeConnection;
    if (!connection || !this.projectId || !this.projectPath) return null;
    return {
      connection,
      projectId: this.projectId,
      projectPath: this.projectPath,
      pipelineId: this.pipelineId,
      currentConnection: () => settings.activeConnection,
    };
  }
  @computed
  get scheduledPlayError() {
    if (!this.playTarget) return null;
    if (hasBackgroundPlays) return this.backgroundPlays.error(this.playTarget);
    const scope = playScope(this.playTarget);
    return [
      scheduledJobPlays.readErrors.get(scope),
      scheduledJobPlays.runner.errorMessage(scope),
    ]
      .filter(Boolean)
      .join('\n');
  }
  playSchedule(job: GitLabJobDC) {
    const target = this.playTarget;
    if (!target) return;
    const scope = playScope(target);
    const queued = hasBackgroundPlays
      ? !!this.backgroundPlays.entry(job.id)
      : scheduledJobPlays.has(scope, job.id);
    if (
      !queued &&
      !(
        canSchedulePlay(job) &&
        this.graphMetadata.data?.jobs[job.id] &&
        (this.jobControls?.allowStatusFallback || job.action === 'cancel')
      )
    )
      return;
    if (hasBackgroundPlays)
      return {
        queued,
        busy: this.backgroundPlays.busy(target, job.id),
        toggle: () =>
          this.backgroundPlays.change(
            target,
            job.id,
            queued ? 'cancel' : 'add',
          ),
      };
    return {
      queued,
      busy: !!scheduledJobPlays.runner.pendingAction(scope, job.id),
      toggle: () =>
        queued
          ? scheduledJobPlays.cancel(scope, job.id)
          : scheduledJobPlays.add(target, job),
    };
  }
  @actionBound
  async runJobs(jobs: readonly GitLabJobDC[]) {
    const key = this.runKey;
    const scope = this.playTarget && playScope(this.playTarget);
    const availableJobs = scope
      ? jobs.filter(
          (job) => !scheduledJobPlays.runner.pendingAction(scope, job.id),
        )
      : jobs;
    if (!availableJobs.length) return;
    if (hasBackgroundPlays && this.playTarget) {
      const target = this.playTarget;
      for (const job of availableJobs) {
        if (
          this.backgroundPlays.entry(job.id) &&
          !(await this.backgroundPlays.change(target, job.id, 'cancel'))
        )
          return;
      }
      if (key !== this.runKey) return;
    } else if (scope) {
      for (const job of availableJobs) scheduledJobPlays.cancel(scope, job.id);
    }
    if (this.related.target) await this.related.runJobs(availableJobs);
    else await this.payload.jobControls?.run(availableJobs);
    if (key === this.runKey) {
      this.refreshGraph();
      if (this.projectPath && this.shouldLoadJobHistory)
        void this.jobHistory.refetch();
    }
  }
  @computed
  get hasPipelineGraph() {
    return Boolean(this.jobs.length || this.upstream || this.downstream.length);
  }
  @computed
  get jobStatuses() {
    const statuses = new Set(this.tabJobs.map(({ status }) => status));
    if (this.jobStatus) statuses.add(this.jobStatus);
    return [...statuses];
  }
  @computed
  get hasJobFilter() {
    return Boolean(this.jobSearch.trim() || this.jobStatus);
  }
  @computed
  get visibleJobs() {
    const term = this.jobSearch.trim().toLowerCase();
    return this.tabJobs.filter(
      (job) =>
        (!this.jobStatus || job.status === this.jobStatus) &&
        (!term ||
          job.name.toLowerCase().includes(term) ||
          job.stage.toLowerCase().includes(term)),
    );
  }
  @actionBound
  setJobSearch(value: string) {
    this.jobSearch = value;
  }
  @actionBound
  setJobStatus(value: string) {
    this.jobStatus = value;
  }
  @actionBound
  selectTab(tab: PipelineDetailsTab) {
    this.clearJobSelection();
    this.jobSearch = '';
    this.jobStatus = '';
    this.tab = tab;
  }
  @actionBound
  selectGraphView(view: 'stage' | 'dependencies') {
    this.graphView = view;
  }
  @actionBound
  setShowDependencies(show: boolean) {
    this.showDependencies = show;
  }
  @actionBound
  openRelated(relation: GitLabPipelineRelationDC) {
    this.related.open(relation, this.payload.pipelineId);
  }
  @actionBound
  private resetRunState() {
    this.selectTab('pipeline');
    this.graphView = 'stage';
    this.clipboard.reset();
    this.contents.current?.scrollTo({
      top: 0,
    });
  }
  @actionBound
  copyPipelineLink() {
    const url = this.pipeline?.web_url;
    if (url) return this.clipboard.copy(() => url);
  }
  constructor(
    globals: Globals,
    params: ViewModelParams<PipelineDetailsDialogProps>,
  ) {
    super(globals, params);
    this.related = new RelatedPipelineRun(globals, this.unmountSignal);
    this.backgroundPlays = new BackgroundJobPlays(
      () => this.playTarget,
      this.unmountSignal,
    );
    this.graphMetadata = createPipelineGraphMetadataQuery({
      globals,
      abortSignal: this.unmountSignal,
      params: () =>
        this.projectPath
          ? {
              projectPath: this.projectPath,
              pipelineId: this.pipelineId,
            }
          : false,
      queryOptions: {
        refetchInterval: () => {
          if (isPipelineActive(this.pipeline?.status ?? '')) return 5000;
          return this.tab === 'pipeline' ? 10000 : false;
        },
      },
    });
    this.jobHistory = createPipelineJobHistoryQuery({
      globals,
      abortSignal: this.unmountSignal,
      params: () =>
        this.projectPath && this.shouldLoadJobHistory
          ? {
              projectPath: this.projectPath,
              pipelineId: this.pipelineId,
            }
          : false,
      queryOptions: {
        refetchInterval: () =>
          this.shouldLoadJobHistory &&
          isPipelineActive(this.pipeline?.status ?? '')
            ? 5000
            : false,
      },
    });
    this.stageOrder = createPipelineStageOrderQuery({
      globals,
      abortSignal: this.unmountSignal,
      params: () => {
        return this.projectPath &&
          (this.graphMetadata.error ||
            this.graphMetadata.data?.stageOrder.length === 0)
          ? {
              projectPath: this.projectPath,
              pipelineId: this.pipelineId,
            }
          : false;
      },
    });
    this.testReportSummary = createPipelineTestReportSummaryQuery({
      globals,
      abortSignal: this.unmountSignal,
      params: () =>
        this.projectId == null
          ? false
          : {
              projectId: this.projectId,
              pipelineId: this.pipelineId,
            },
      queryOptions: {
        refetchInterval: () =>
          isPipelineActive(this.pipeline?.status ?? '') ? 5000 : false,
      },
    });
  }
  @computed
  get openedJob() {
    const selectedId = this.selectedJobId;
    if (selectedId === null) return undefined;
    return this.allJobs.find(({ id }) => id === selectedId);
  }
  @computed
  get jobAttempts() {
    const job = this.openedJob;
    if (
      !job ||
      this.projectId == null ||
      !this.projectPath ||
      job.kind === 'external'
    )
      return [];
    return this.allJobs.filter(
      (attempt) =>
        attempt.name === job.name &&
        attempt.stage === job.stage &&
        (attempt.kind ?? 'build') === (job.kind ?? 'build'),
    );
  }
  @computed
  get selectedJob() {
    return (
      this.jobAttempts.find(({ id }) => id === this.selectedAttemptId) ??
      this.openedJob
    );
  }
  @actionBound
  selectJobAttempt(id: number) {
    this.selectedAttemptId = id;
  }
  @actionBound
  openJob(id: number, trigger: HTMLButtonElement) {
    trigger.focus({
      preventScroll: true,
    });
    this.selectedAttemptId = null;
    this.selectedJobId = id;
  }
  @actionBound
  clearJobSelection() {
    this.selectedJobId = null;
    this.selectedAttemptId = null;
  }
  @actionBound
  handleJobClose() {
    const id = this.selectedJobId;
    this.clearJobSelection();
    this.payload.onLinkedJobClose?.();
    // A refresh may have replaced the original button while the log was open.
    if (id != null) {
      this.dialog.current
        ?.querySelector<HTMLButtonElement>(
          `[data-pipeline-job-id="${id}"] > button`,
        )
        ?.focus({ preventScroll: true });
    }
  }
  closeJob = () => this.jobDialog.current?.close();
  private focusJobFilter(input: HTMLInputElement | null) {
    if (
      !input ||
      input.ownerDocument.defaultView?.matchMedia('(pointer: coarse)').matches
    )
      return false;
    input.focus({
      preventScroll: true,
    });
    return true;
  }
  @actionBound
  refresh() {
    if (this.related.target) this.related.refresh();
    else this.payload.onRefresh();
    this.refreshGraph();
    if (this.projectPath && this.shouldLoadJobHistory)
      void this.jobHistory.refetch();
    const connection = this.globals.stores.settings.activeConnection;
    if (connection && this.projectId != null)
      void refreshPipelineTestReport(connection, {
        projectId: this.projectId,
        pipelineId: this.pipelineId,
      });
  }
  @actionBound
  async runRelatedPipelineAction() {
    const key = this.runKey;
    await this.related.runPipelineAction();
    if (this.runKey === key) this.refresh();
  }
  refreshGraph() {
    if (!this.projectPath) return;
    if (
      this.graphMetadata.error ||
      this.graphMetadata.data?.stageOrder.length === 0
    )
      void this.stageOrder.refetch();
    return this.graphMetadata.refetch();
  }
  close = () => this.dialog.current?.close();
  handleClose = () => {
    const dialog = this.dialog.current;
    if (!dialog || dialog.open) return;
    if (this.payload.manager) {
      // Native focus restoration happens before the workbench stops being inert.
      delete dialog.ownerDocument.body.dataset.pipelineManagerOpen;
      const trigger = this.managerTrigger;
      const id = trigger?.dataset.pipelineOpener;
      const opener =
        !trigger?.isConnected && id
          ? dialog.ownerDocument.querySelector<HTMLButtonElement>(
              `[data-pipeline-opener="${CSS.escape(id)}"]`,
            )
          : trigger;
      opener?.focus({ preventScroll: true });
    }
    this.payload.onClose();
  };
  @computed
  get stages() {
    return groupPipelineStages(
      this.jobs,
      this.graphMetadata.data?.stageOrder.length
        ? this.graphMetadata.data.stageOrder
        : (this.stageOrder.data ?? []),
      getLocale(),
    );
  }
  @computed
  get visibleJobIds() {
    return new Set(this.visibleJobs.map(({ id }) => id));
  }
  @computed
  get dependencyLayout() {
    return pipelineDependencyLayout(this.stages);
  }
  willMount() {
    reaction(
      () => `${this.payload.projectId}/${this.payload.pipelineId}`,
      this.related.reset,
      {
        signal: this.unmountSignal,
      },
    );
    reaction(() => this.runKey, this.resetRunState, {
      signal: this.unmountSignal,
    });
    reaction(
      () => this.dialog.current,
      (dialog) => {
        if (!dialog) return;
        if (this.payload.manager) dialog.show();
        else dialog.showModal();
        this.closeButton.current?.focus({
          preventScroll: true,
        });
      },
      {
        fireImmediately: true,
        signal: this.unmountSignal,
      },
    );
    reaction(
      () => this.payload.linkedJobId,
      (id) => {
        if (id) this.related.reset();
        this.selectedJobId = id ?? null;
        this.selectedAttemptId = id ?? null;
      },
      {
        fireImmediately: true,
        signal: this.unmountSignal,
      },
    );
    if (this.payload.manager && !('closedBy' in HTMLDialogElement.prototype)) {
      document.addEventListener(
        'keydown',
        (event) => {
          if (
            event.key === 'Escape' &&
            !event.defaultPrevented &&
            this.dialog.current?.open &&
            !document.querySelector('dialog:modal')
          ) {
            event.preventDefault();
            this.close();
          }
        },
        {
          signal: this.unmountSignal,
        },
      );
    }
  }
}
