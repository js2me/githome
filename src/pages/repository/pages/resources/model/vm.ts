import { actionBound, computed, reaction } from '@xmob/core';
import {
  isResourceId,
  type ProjectResource,
  projectResourceLinks,
} from '@/features/workspace-navigation/model/links/project-resource';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import type { GitLabCommitDC, GitLabJobDC } from '@/shared/api/gitlab';
import type {
  EnvironmentActor,
  EnvironmentDeployment,
} from '@/shared/api/gitlab/endpoints/environments/types';
import { createGitlabQuery } from '@/shared/api/gitlab/queries/core/create-query';
import { createProjectQuery } from '@/shared/api/gitlab/queries/projects';
import { createCommitDiffQuery } from '@/shared/api/gitlab/queries/repository';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import { userReference } from '@/shared/lib/navigation/user-profile';
import type { RepositoryPageVM } from '../../../model/vm';
import { CommitActions } from './commit/actions';
import { CommitDiscussions } from './commit/discussions';
import { type CommitDetails, CommitInfo } from './commit/info';

type Job = GitLabJobDC & {
  pipeline?: { id: number; project_id?: number; web_url?: string };
  user?: EnvironmentActor;
  ref?: string;
  commit?: { id: string; title?: string };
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

  readonly remote = createProjectQuery({
    globals: this.globals,
    abortSignal: this.unmountSignal,
    params: () => {
      const path = this.globals.query.data.remote;
      return path &&
        this.target &&
        this.target.resource !== 'user' &&
        path.split('/').length >= 2 &&
        path.split('/').every((part) => part && part !== '.' && part !== '..')
        ? { projectId: path }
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
    Job | GitLabCommitDC | EnvironmentDeployment
  >({
    globals: this.globals,
    abortSignal: this.unmountSignal,
    params: () => {
      const { target, projectId } = this;
      if (
        !target ||
        !projectId ||
        this.openCommitFiles ||
        target.resource === 'pipeline' ||
        target.resource === 'user'
      )
        return false;
      const value = encodeURIComponent(target.value);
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

  readonly commitInfo = new CommitInfo(this);
  readonly commitActions = new CommitActions(this);
  readonly diff = createCommitDiffQuery({
    globals: this.globals,
    abortSignal: this.unmountSignal,
    params: () =>
      this.target?.resource === 'commit' &&
      !this.openCommitFiles &&
      this.commitInfo.target && {
        projectId: this.commitInfo.target.projectId,
        commitId: this.commitInfo.target.sha,
      },
    queryOptions: { retry: false },
  });
  readonly commitDiscussions = new CommitDiscussions(this);

  get job() {
    return this.target?.resource === 'job'
      ? (this.resource.data as Job | undefined)
      : undefined;
  }
  private get openCommitFiles() {
    return (
      this.target?.resource === 'commit' &&
      this.globals.query.data.view === 'files'
    );
  }
  get commit() {
    return this.target?.resource === 'commit'
      ? (this.resource.data as CommitDetails | undefined)
      : undefined;
  }
  get deployment() {
    return this.target?.resource === 'deployment'
      ? (this.resource.data as EnvironmentDeployment | undefined)
      : undefined;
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
      () => {
        const { target, connection } = this;
        if (target?.resource !== 'user') return null;
        const userRef = /^[1-9]\d*$/.test(target.value)
          ? (userReference({ id: Number(target.value) }) ??
            userReference({ username: target.value }))
          : userReference({ username: target.value });
        const connectionId = this.globals.query.data.account ?? connection?.id;
        return userRef ? { userRef, connectionId } : null;
      },
      (target) => {
        if (target)
          void this.globals.routes.user.open(
            { userRef: target.userRef },
            {
              replace: true,
              mergeQuery: false,
              query: target.connectionId
                ? accountQuery(target.connectionId)
                : {},
            },
          );
      },
      { fireImmediately: true, signal: this.unmountSignal },
    );

    reaction(
      () =>
        this.openCommitFiles && this.projectId && this.connection
          ? {
              projectId: this.projectId,
              commit: this.target?.value,
              account: this.connection.id,
            }
          : null,
      (target) => {
        if (target) {
          const { projectId, ...query } = target;
          void this.globals.routes.files.open(
            { projectId },
            { replace: true, mergeQuery: false, query },
          );
        }
      },
      { fireImmediately: true, signal: this.unmountSignal },
    );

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
