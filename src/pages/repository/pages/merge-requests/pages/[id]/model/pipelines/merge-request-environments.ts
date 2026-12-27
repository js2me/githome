import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { resolveProjectTarget } from '@/features/workspace-navigation/model/links/resolve-project-target';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab';
import { pipelineProjectPath } from '@/shared/api/gitlab/endpoints/merge-requests/environments/environment-links';
import {
  getMergeRequestEnvironments,
  runEnvironmentAction,
} from '@/shared/api/gitlab/endpoints/merge-requests/environments/get-merge-request-environments';
import type { PipelineEnvironment } from '@/shared/api/gitlab/endpoints/merge-requests/environments/types';
import { defineGitlabApiQuery } from '@/shared/api/gitlab/queries/core/define-query';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import { parseEnvironmentLocation } from '@/shared/lib/gitlab/links/environments/environment';
import { matchGitlabProject } from '@/shared/lib/gitlab/links/project';
import { t } from '@/shared/lib/i18n';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import type { HistoryTarget } from '../../../../../environments/model/history/deployment-history';
import type { SelectedPipeline } from './select-pipelines';

const createEnvironmentsQuery = defineGitlabApiQuery<
  PipelineEnvironment[],
  Parameters<typeof getMergeRequestEnvironments>[1]
>({
  queryKey: ({ connection, mrProjectPath, iid, merged, pipeline }) => [
    'merge-request-environments',
    ...gitlabConnectionKey(connection),
    mrProjectPath,
    iid,
    merged,
    pipeline.projectId,
    pipeline.pipelineId,
  ],
  queryFn: ({ connection, signal, ...context }) =>
    getMergeRequestEnvironments(connection, context, signal),
  queryOptions: { retry: false, staleTime: 10_000, refetchInterval: 30_000 },
});

type Action = 'deploy' | 'stop';

interface Options {
  globals: Workspace;
  abortSignal: AbortSignal;
  context: () => { projectId: number; mr: GitLabMergeRequestDC } | null;
  currentPipeline: () => SelectedPipeline | undefined;
  projectPath: () => string;
  refreshPipelines: () => void;
}

export class MergeRequestEnvironments {
  readonly query;
  @observableRef private accessor historyState: {
    scope: string;
    environment: PipelineEnvironment;
    target?: HistoryTarget;
    error?: boolean;
  } | null = null;
  private historyRequest?: AbortController;
  private historyTrigger?: HTMLElement;
  private historyPanel?: HTMLDialogElement;
  private historyPosition?: AbortController;
  private readonly pending = observable.set<string>();
  @observable private accessor failure: {
    scope: string;
    environment: string;
    error: unknown;
  } | null = null;

  constructor(private readonly options: Options) {
    options.abortSignal.addEventListener(
      'abort',
      () => this.historyRequest?.abort(),
      { once: true },
    );
    this.query = createEnvironmentsQuery({
      globals: options.globals,
      abortSignal: options.abortSignal,
      params: () => this.parameters,
    });
  }

  private get parameters() {
    const context = this.options.context();
    const current = this.options.currentPipeline();
    const mrProjectPath = this.options.projectPath();
    const connection = this.options.globals.stores.settings.activeConnection;
    if (!context || !current || !mrProjectPath || !connection) return null;
    const projectPath =
      current.projectId === context.projectId
        ? mrProjectPath
        : pipelineProjectPath(connection.gitlabUrl, current.pipeline.web_url);
    if (!projectPath) return null;
    const run = current.pipeline;
    return {
      mrProjectPath,
      iid: context.mr.iid,
      merged: context.mr.state === 'merged',
      pipeline: {
        projectId: current.projectId,
        projectPath,
        pipelineId: run.id,
        sha: run.sha,
        ref: run.ref,
        createdAt: run.created_at,
      },
    };
  }

  private get scope() {
    const connection = this.options.globals.stores.settings.activeConnection;
    const params = this.parameters;
    return params && connection
      ? JSON.stringify([
          ...gitlabConnectionKey(connection),
          params.mrProjectPath,
          params.iid,
          params.merged,
          params.pipeline.projectId,
          params.pipeline.pipelineId,
        ])
      : null;
  }

  get actionError() {
    const failure = this.failure;
    if (!failure || failure.scope !== this.scope) return null;
    return t('pipelines.jobActionError', {
      name: failure.environment,
      error:
        failure.error instanceof Error
          ? failure.error.message
          : t('common.couldNotCompleteTheAction'),
    });
  }

  private environmentLocation(environment: PipelineEnvironment) {
    const location =
      environment.href && parseEnvironmentLocation(environment.href);
    return location && location.id === environment.id ? location : undefined;
  }

  private environmentProjectId(environment: PipelineEnvironment) {
    const location = this.environmentLocation(environment);
    const { globals, context } = this.options;
    const connection = globals.stores.settings.activeConnection;
    const params = this.parameters;
    if (!location || !connection || !params) return;
    const match = matchGitlabProject(location, connection.gitlabUrl);
    if (!match) return;
    return match.projectPath === params.mrProjectPath
      ? context()?.projectId
      : match.projectPath === params.pipeline.projectPath
        ? params.pipeline.projectId
        : undefined;
  }

  private createEnvironmentHref(
    projectId: number,
    environmentId: number,
    connectionId: string,
  ) {
    return this.options.globals.routes.environment.createUrl(
      { projectId, environmentId },
      accountQuery(connectionId),
      { mergeQuery: false },
    );
  }

  environmentHref(environment: PipelineEnvironment) {
    const projectId = this.environmentProjectId(environment);
    const connection = this.options.globals.stores.settings.activeConnection;
    return projectId && connection
      ? this.createEnvironmentHref(projectId, environment.id, connection.id)
      : undefined;
  }

  get workspace() {
    return this.options.globals;
  }

  get history() {
    return this.historyState?.scope === this.scope ? this.historyState : null;
  }

  get historyHref() {
    const target = this.history?.target;
    if (target)
      return this.createEnvironmentHref(
        target.projectId,
        target.environmentId,
        target.connection.id,
      );
    return undefined;
  }

  @actionBound
  closeHistory(restoreFocus = true) {
    const trigger = this.historyTrigger;
    this.historyRequest?.abort();
    this.historyRequest = undefined;
    this.historyTrigger = undefined;
    this.historyState = null;
    if (restoreFocus && trigger?.isConnected)
      trigger.focus({ preventScroll: true });
  }

  @actionBound
  attachHistoryPanel(panel: HTMLDialogElement | null) {
    this.historyPosition?.abort();
    this.historyPanel?.removeEventListener('toggle', this.historyToggled);
    this.historyPanel = panel ?? undefined;
    const trigger = this.historyTrigger;
    if (!panel || !trigger) return;
    const position = new AbortController();
    this.historyPosition = position;
    const update = () => positionHistoryPanel(panel, trigger);
    window.addEventListener('resize', update, { signal: position.signal });
    window.addEventListener(
      'scroll',
      (event) => {
        if (!(event.target instanceof Node) || !panel.contains(event.target))
          update();
      },
      { capture: true, passive: true, signal: position.signal },
    );
    update();
    if (typeof panel.showPopover === 'function') {
      panel.setAttribute('popover', 'auto');
      panel.addEventListener('toggle', this.historyToggled);
      panel.showPopover();
    } else {
      panel.showModal();
    }
    panel
      .querySelector<HTMLElement>('[data-environment-history-close]')
      ?.focus({ preventScroll: true });
  }

  @actionBound
  historyToggled(event: Event) {
    if (
      'newState' in event &&
      event.newState === 'closed' &&
      this.historyPanel === event.currentTarget
    ) {
      this.closeHistory(false);
    }
  }

  @actionBound
  async openEnvironment(
    environment: PipelineEnvironment,
    trigger: HTMLElement,
  ) {
    if (this.history?.environment.id === environment.id) {
      this.closeHistory();
      return;
    }
    const { globals, abortSignal } = this.options;
    const location = this.environmentLocation(environment);
    const scope = this.scope;
    if (!location || !scope) return;
    this.historyRequest?.abort();
    const controller = new AbortController();
    this.historyRequest = controller;
    const signal = AbortSignal.any([abortSignal, controller.signal]);
    this.historyTrigger = trigger;
    this.historyState = { scope, environment };

    try {
      const knownId = this.environmentProjectId(environment);
      const settings = globals.stores.settings;
      const cached = knownId && globals.stores.repository.project;
      const current = settings.activeConnection;
      const knownMatch =
        current && matchGitlabProject(location, current.gitlabUrl);
      const { project, connection } =
        cached &&
        current &&
        cached.id === knownId &&
        cached.path_with_namespace === knownMatch?.projectPath
          ? { project: cached, connection: current }
          : await resolveProjectTarget(globals, location, signal);
      if (signal.aborted || this.scope !== scope) return;
      const role = Math.max(
        project.permissions?.project_access?.access_level ?? 0,
        project.permissions?.group_access?.access_level ?? 0,
      );
      runInAction(() => {
        this.historyState = {
          scope,
          environment,
          target: {
            connection,
            projectId: project.id,
            projectPath: project.path_with_namespace,
            environmentId: environment.id,
            environmentName: environment.name,
            canManage: role >= 30,
          },
        };
      });
    } catch {
      if (!signal.aborted && scope === this.scope)
        runInAction(() => {
          this.historyState = { scope, environment, error: true };
        });
    }
  }

  isPending(environment: PipelineEnvironment) {
    return this.pending.has(`${this.scope}/${environment.id}`);
  }

  @actionBound
  async run(action: Action, environment: PipelineEnvironment) {
    const connection = this.options.globals.stores.settings.activeConnection;
    const target = environment[action];
    const scope = this.scope;
    if (!scope || !connection || !target || this.isPending(environment)) return;
    const key = `${scope}/${environment.id}`;
    const signal = this.options.abortSignal;
    this.failure = null;
    this.pending.add(key);
    try {
      await runEnvironmentAction(connection, action, target, signal);
      if (!signal.aborted && scope === this.scope) {
        this.options.refreshPipelines();
        await this.query.refetch();
      }
    } catch (error) {
      if (!signal.aborted && scope === this.scope)
        runInAction(() => {
          this.failure = { scope, environment: environment.name, error };
        });
    } finally {
      runInAction(() => this.pending.delete(key));
    }
  }
}

function positionHistoryPanel(panel: HTMLDialogElement, trigger: HTMLElement) {
  const rect = trigger.getBoundingClientRect();
  const edge = 10;
  const gap = 6;
  const roomBelow = window.innerHeight - rect.bottom - gap - edge;
  const roomAbove = rect.top - gap - edge;
  const below = roomBelow >= 340 || roomBelow >= roomAbove;
  const width = Math.min(540, window.innerWidth - edge * 2);
  const left = Math.min(
    Math.max(edge, rect.left),
    window.innerWidth - width - edge,
  );
  const anchor = below
    ? rect.bottom + gap
    : window.innerHeight - rect.top + gap;
  panel.dataset.placement = below ? 'below' : 'above';
  panel.style.setProperty('--history-left', `${left}px`);
  panel.style.setProperty('--history-anchor', `${Math.max(edge, anchor)}px`);
  panel.style.setProperty(
    '--history-available',
    `${Math.max(0, below ? roomBelow : roomAbove)}px`,
  );
}
