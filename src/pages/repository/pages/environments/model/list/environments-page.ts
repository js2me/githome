import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { queryClient } from 'mobx-tanstack-query/preset';
import { projectResourceLinks } from '@/features/workspace-navigation/model/links/project-resource';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import {
  fetchGitlabWebJson,
  gitlabDelete,
  gitlabPost,
} from '@/shared/api/gitlab/client';
import { getEnvironmentList } from '@/shared/api/gitlab/endpoints/environments/list';
import {
  environmentJobId,
  environmentsWebPath,
} from '@/shared/api/gitlab/endpoints/environments/paths';
import type {
  EnvironmentJob,
  EnvironmentListPage,
  EnvironmentListParams,
  ProjectEnvironment,
} from '@/shared/api/gitlab/endpoints/environments/types';
import { defineGitlabApiQuery } from '@/shared/api/gitlab/queries/core/define-query';
import {
  gitlabConnectionKey,
  gitlabRestResourceKey,
} from '@/shared/api/gitlab/queries/core/keys';
import { t } from '@/shared/lib/i18n';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import type { RepositoryPageVM } from '../../../../model/vm';

const listKey = (
  connection: NonNullable<EnvironmentsPageVM['connection']>,
  projectId: number,
) =>
  [
    'project-environments',
    ...gitlabConnectionKey(connection),
    projectId,
  ] as const;

const createListQuery = defineGitlabApiQuery<
  EnvironmentListPage,
  EnvironmentListParams
>({
  queryKey: ({ connection, projectId, ...params }) => [
    ...listKey(connection, projectId),
    params,
  ],
  queryFn: ({ connection, signal, ...params }) =>
    getEnvironmentList(connection, params, signal),
  queryOptions: {
    retry: false,
    staleTime: 5000,
    refetchInterval: ({ state }) =>
      (state.data as EnvironmentListPage | undefined)?.pollInterval ?? 30_000,
  },
});

export type EnvironmentOperation =
  | { kind: 'create' | 'cleanup' | 'review' }
  | {
      kind: 'stop' | 'force' | 'remove' | 'pin';
      environment: ProjectEnvironment;
    }
  | {
      kind: 'play' | 'retry';
      environment: ProjectEnvironment;
      jobId: number;
      jobName: string;
    };

export class EnvironmentsPageVM extends WorkspaceVM<{}, RepositoryPageVM> {
  @observable accessor pending = false;
  @observable accessor error = '';
  @observableRef accessor operation: EnvironmentOperation | null = null;
  @observable private accessor draftSearch: string | undefined;
  private searchTimer?: ReturnType<typeof setTimeout>;
  private dialog: HTMLDialogElement | null = null;

  protected willMount() {
    this.unmountSignal.addEventListener(
      'abort',
      () => clearTimeout(this.searchTimer),
      { once: true },
    );
  }

  readonly list = createListQuery({
    globals: this.globals,
    abortSignal: this.unmountSignal,
    params: () => this.params,
  });

  get connection() {
    return this.globals.stores.settings.activeConnection;
  }

  get projectPath() {
    return this.parentViewModel.project?.path_with_namespace ?? '';
  }

  get canManage() {
    const permissions = this.parentViewModel.project?.permissions;
    return (
      Math.max(
        permissions?.project_access?.access_level ?? 0,
        permissions?.group_access?.access_level ?? 0,
      ) >= 30
    );
  }

  get canConfigure() {
    const permissions = this.parentViewModel.project?.permissions;
    return (
      Math.max(
        permissions?.project_access?.access_level ?? 0,
        permissions?.group_access?.access_level ?? 0,
      ) >= 40
    );
  }

  get scope() {
    return this.globals.query.data.scope === 'stopped'
      ? ('stopped' as const)
      : ('active' as const);
  }

  get folder() {
    const value = this.globals.query.data.folder?.trim() ?? '';
    return value === '.' || value === '..' ? '' : value;
  }

  get search() {
    return this.globals.query.data.search ?? '';
  }

  get page() {
    const id = Number(this.globals.query.data.page);
    return Number.isSafeInteger(id) && id > 0 ? id : 1;
  }

  get params(): EnvironmentListParams | null {
    const { projectId } = this.parentViewModel;
    if (
      !this.globals.routes.environments.isOpened ||
      !projectId ||
      !this.projectPath
    )
      return null;
    return {
      projectId,
      projectPath: this.projectPath,
      canManage: this.canManage,
      scope: this.scope,
      folder: this.folder,
      search: this.search.trim().length >= 3 ? this.search.trim() : '',
      page: this.page,
    };
  }

  listHref(overrides: Record<string, string | null> = {}) {
    return this.globals.routes.environments.createUrl(
      { projectId: this.parentViewModel.projectIdParam },
      {
        ...accountQuery(this.connection?.id ?? ''),
        scope: this.scope === 'stopped' ? 'stopped' : null,
        search: this.search || null,
        folder: this.folder || null,
        page: null,
        ...overrides,
      },
      { mergeQuery: false },
    );
  }

  environmentHref(environmentId: number) {
    return this.globals.routes.environment.createUrl(
      { projectId: this.parentViewModel.projectIdParam, environmentId },
      accountQuery(this.connection?.id ?? ''),
      { mergeQuery: false },
    );
  }

  get links() {
    const { projectId } = this.parentViewModel;
    const connection = this.connection;
    return projectId && connection
      ? projectResourceLinks(this.globals, {
          projectId,
          connection,
          projectPath: this.projectPath,
        })
      : undefined;
  }

  get projectError() {
    return this.parentViewModel.errorMessage;
  }

  get searchValue() {
    return this.draftSearch ?? this.search;
  }

  @actionBound
  showOperation(operation: EnvironmentOperation) {
    this.error = '';
    this.operation = operation;
  }

  @actionBound
  attachDialog(element: HTMLDialogElement | null) {
    this.dialog = element;
    if (element && !element.open) element.showModal();
  }

  @actionBound
  closeDialog() {
    this.dialog?.close();
  }

  @actionBound
  clearOperation() {
    this.operation = null;
  }

  @actionBound
  setSearch(value: string) {
    this.draftSearch = value;
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      runInAction(() => {
        this.globals.query.update(
          { search: value || null, page: null },
          { replace: true },
        );
        this.draftSearch = undefined;
      });
    }, 220);
  }

  jobId(job: EnvironmentJob, action: 'play' | 'retry') {
    if (!this.connection) return;
    const path = action === 'play' ? job.play_path : job.retry_path;
    if (!path && action === 'play' && job.status === 'manual') return job.id;
    return environmentJobId(
      this.connection.gitlabUrl,
      this.projectPath,
      action,
      path,
    );
  }

  @actionBound
  async run(operation: EnvironmentOperation, body: Record<string, string>) {
    const { connection, params } = this;
    if (!connection || !params || this.pending || operation.kind === 'review')
      return false;
    const signal = this.unmountSignal;
    const scope = this.globals.routes.repository.params?.projectId;
    this.pending = true;
    this.error = '';
    try {
      const created = await mutate(connection, params, operation, body, signal);
      if (
        signal.aborted ||
        this.connection !== connection ||
        this.globals.routes.repository.params?.projectId !== scope
      )
        return false;
      const root = `/projects/${params.projectId}`;
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: listKey(connection, params.projectId),
        }),
        queryClient.invalidateQueries({
          queryKey: gitlabRestResourceKey(connection, `${root}/deployments`),
        }),
        'environment' in operation &&
          queryClient.invalidateQueries({
            queryKey: gitlabRestResourceKey(
              connection,
              `${root}/environments/${operation.environment.id}`,
            ),
          }),
      ]);
      if (signal.aborted || this.connection !== connection) return false;
      if (operation.kind === 'create' && created?.id) {
        await this.globals.routes.environment.open(
          { projectId: params.projectId, environmentId: created.id },
          { mergeQuery: false, query: accountQuery(connection.id) },
        );
      } else {
        if (this.page > 1 && this.list.data?.items.length === 0)
          runInAction(() =>
            this.globals.query.update({ page: String(this.page - 1) }),
          );
      }
      return true;
    } catch (error) {
      if (!signal.aborted)
        runInAction(() => {
          this.error =
            error instanceof Error
              ? error.message
              : t('common.couldNotCompleteTheAction');
        });
      return false;
    } finally {
      runInAction(() => {
        this.pending = false;
      });
    }
  }
}

function mutate(
  connection: NonNullable<EnvironmentsPageVM['connection']>,
  params: EnvironmentListParams,
  operation: EnvironmentOperation,
  body: Record<string, string>,
  signal: AbortSignal,
) {
  const root = `/projects/${params.projectId}`;
  if (operation.kind === 'create')
    return gitlabPost<ProjectEnvironment>(
      connection,
      `${root}/environments`,
      body,
      signal,
    );
  if (operation.kind === 'cleanup')
    return gitlabPost<void>(
      connection,
      `${root}/environments/stop_stale`,
      body,
      signal,
    );
  if ('jobId' in operation)
    return gitlabPost<void>(
      connection,
      `${root}/jobs/${operation.jobId}/${operation.kind}`,
      {},
      signal,
    );
  if (!('environment' in operation)) return;
  const id = operation.environment.id;
  const resource = `${root}/environments/${id}`;
  if (operation.kind === 'remove')
    return gitlabDelete(connection, resource, signal);
  if (operation.kind === 'pin')
    return fetchGitlabWebJson<void>(
      connection,
      `${environmentsWebPath(params.projectPath)}/${id}/cancel_auto_stop.json`,
      { method: 'POST', signal },
    );
  return gitlabPost<void>(
    connection,
    `${resource}/stop`,
    operation.kind === 'force' ? { force: true } : {},
    signal,
  );
}
