import { actionBound, computed, reaction } from 'mobx';
import {
  isResourceId,
  type ProjectResource,
  projectResourceLinks,
  WorkspaceVM,
} from '@/features/workspace-navigation';
import type {
  GitLabCommitDC,
  GitLabJobDC,
  GitLabProjectDC,
} from '@/shared/api/gitlab';
import type {
  EnvironmentActor,
  EnvironmentDeployment,
} from '@/shared/api/gitlab/endpoints/environments/types';
import { createGitlabQuery } from '@/shared/api/gitlab/queries/core/create-query';
import { createCommitDiffQuery } from '@/shared/api/gitlab/queries/repository';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import type { RepositoryPageVM } from '../../../model/page-vm';

type Job = GitLabJobDC & {
  pipeline?: { id: number; project_id?: number; web_url?: string };
  user?: EnvironmentActor;
  ref?: string;
  commit?: { id: string; title?: string };
};
type User = EnvironmentActor & {
  bio?: string;
  location?: string;
  organization?: string;
  public_email?: string;
};
const idResources = new Set<ProjectResource>(['job', 'deployment', 'pipeline']);

export class ProjectResourcePageVM extends WorkspaceVM<{}, RepositoryPageVM> {
  get connection() {
    return this.globals.stores.settings.activeConnection;
  }

  @computed
  get target() {
    const { resource, value } =
      this.globals.routes.projectResource.params ?? {};
    if (!value) return null;
    if (resource === 'commit' && /^[0-9a-f]{7,64}$/i.test(value))
      return { resource, value } as const;
    if (
      resource === 'user' &&
      /^[\w.-]+$/.test(value) &&
      value !== '.' &&
      value !== '..'
    )
      return { resource, value } as const;
    if (
      resource &&
      idResources.has(resource as ProjectResource) &&
      /^[1-9]\d*$/.test(value) &&
      isResourceId(Number(value))
    )
      return {
        resource: resource as 'job' | 'deployment' | 'pipeline',
        value,
      } as const;
    return null;
  }

  readonly remote = createGitlabQuery<GitLabProjectDC>({
    globals: this.globals,
    abortSignal: this.unmountSignal,
    params: () => {
      const path = this.globals.query.data.remote;
      return path &&
        this.target &&
        path.split('/').length >= 2 &&
        path.split('/').every((part) => part && part !== '.' && part !== '..')
        ? { path: `/projects/${encodeURIComponent(path)}` }
        : false;
    },
    queryOptions: { retry: false },
  });

  @computed
  get project() {
    return this.globals.query.data.remote
      ? this.remote.data
      : this.parentViewModel.project;
  }

  @computed
  get projectId() {
    return this.globals.query.data.remote
      ? this.remote.data?.id
      : this.parentViewModel.projectId;
  }

  @computed
  get links() {
    const { projectId, connection, project } = this;
    return projectId && connection && project?.path_with_namespace
      ? projectResourceLinks(this.globals, {
          projectId,
          connection,
          projectPath: project.path_with_namespace,
        })
      : undefined;
  }

  readonly resource = createGitlabQuery<
    Job | GitLabCommitDC | EnvironmentDeployment | User | User[]
  >({
    globals: this.globals,
    abortSignal: this.unmountSignal,
    params: () => {
      const { target, projectId } = this;
      if (!target || !projectId || target.resource === 'pipeline') return false;
      const value = encodeURIComponent(target.value);
      if (target.resource === 'user')
        return /^[1-9]\d*$/.test(value)
          ? { path: `/users/${value}` }
          : { path: '/users', query: { username: target.value } };
      const collection =
        target.resource === 'commit'
          ? 'repository/commits'
          : target.resource === 'job'
            ? 'jobs'
            : 'deployments';
      return { path: `/projects/${projectId}/${collection}/${value}` };
    },
    queryOptions: { retry: false },
  });

  readonly diff = createCommitDiffQuery({
    globals: this.globals,
    abortSignal: this.unmountSignal,
    params: () =>
      this.target?.resource === 'commit' &&
      Boolean(this.projectId) && {
        projectId: this.projectId as number,
        commitId: this.target.value,
      },
    queryOptions: { retry: false },
  });

  get job() {
    return this.target?.resource === 'job'
      ? (this.resource.data as Job | undefined)
      : undefined;
  }
  get commit() {
    return this.target?.resource === 'commit'
      ? (this.resource.data as GitLabCommitDC | undefined)
      : undefined;
  }
  get deployment() {
    return this.target?.resource === 'deployment'
      ? (this.resource.data as EnvironmentDeployment | undefined)
      : undefined;
  }
  get user() {
    if (this.target?.resource !== 'user') return undefined;
    const data = this.resource.data as User | User[] | undefined;
    return Array.isArray(data)
      ? data.find(
          ({ username }) =>
            username.toLowerCase() === this.target?.value.toLowerCase(),
        )
      : data;
  }

  get environmentHref() {
    const environmentId =
      this.deployment?.environment?.id ??
      Number(this.globals.query.data.environment);
    const { projectId, connection } = this;
    return isResourceId(environmentId) && projectId && connection
      ? this.globals.routes.environment.createUrl(
          { projectId, environmentId },
          accountQuery(connection.id),
          { mergeQuery: false },
        )
      : undefined;
  }

  protected willMount() {
    reaction(
      () =>
        this.target?.resource === 'pipeline' &&
        this.projectId &&
        this.connection
          ? {
              projectId: this.projectId,
              pipeline: this.target.value,
              connectionId: this.connection.id,
            }
          : null,
      (target) => {
        if (target)
          void this.globals.routes.pipelines.open(
            { projectId: target.projectId },
            {
              replace: true,
              mergeQuery: false,
              query: {
                ...accountQuery(target.connectionId),
                pipeline: target.pipeline,
              },
            },
          );
      },
      { fireImmediately: true, signal: this.unmountSignal },
    );
  }

  @actionBound
  retry() {
    void (this.remote.error ? this.remote.refetch() : this.resource.refetch());
  }
}
