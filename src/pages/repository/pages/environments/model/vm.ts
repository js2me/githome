import { computed } from '@xmob/core';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import type { ProjectEnvironment } from '@/shared/api/gitlab/endpoints/environments/types';
import { httpLink } from '@/shared/api/gitlab/endpoints/merge-requests/environments/environment-links';
import { createGitlabQuery } from '@/shared/api/gitlab/queries/core/create-query';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import type { RepositoryPageVM } from '../../../model/vm';
import type { HistoryTarget } from './history/deployment-history';

export class EnvironmentPageVM extends WorkspaceVM<{}, RepositoryPageVM> {
  readonly environment = createGitlabQuery<ProjectEnvironment>({
    globals: this.globals,
    abortSignal: this.unmountSignal,
    params: () => {
      const { projectId } = this.parentViewModel;
      const id = this.environmentId;
      return (
        projectId !== null &&
        id !== null && {
          path: `/projects/${projectId}/environments/${id}`,
        }
      );
    },
    queryOptions: { retry: false },
  });

  @computed
  get environmentId() {
    const value = this.globals.routes.environment.params?.environmentId;
    const id = Number(value);
    return value && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(id)
      ? id
      : null;
  }

  @computed
  get externalUrl() {
    const connection = this.globals.stores.settings.activeConnection;
    const environment = this.environment.data;
    return connection && environment?.state !== 'stopped'
      ? httpLink(
          environment?.external_url,
          normalizeGitlabBaseUrl(connection.gitlabUrl),
        )
      : undefined;
  }

  @computed
  get historyTarget(): HistoryTarget | undefined {
    const connection = this.globals.stores.settings.activeConnection;
    const { projectId, project } = this.parentViewModel;
    const environment = this.environment.data;
    if (
      !connection ||
      projectId === null ||
      !project?.path_with_namespace ||
      !environment?.name ||
      environment.id !== this.environmentId
    )
      return undefined;
    const role = Math.max(
      project.permissions?.project_access?.access_level ?? 0,
      project.permissions?.group_access?.access_level ?? 0,
    );
    return {
      connection,
      projectId,
      projectPath: project.path_with_namespace,
      environmentId: environment.id,
      environmentName: environment.name,
      canManage: role >= 30,
    };
  }
}
