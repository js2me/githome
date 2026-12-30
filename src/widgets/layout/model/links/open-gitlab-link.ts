import { queryClient } from 'mobx-tanstack-query/preset';
import { resolveMergeRequestLink } from '@/features/merge-requests/model/merge-request-link';
import { resolveProjectTarget } from '@/features/workspace-navigation/model/links/resolve-project-target';
import type { Workspace } from '@/features/workspace-navigation/model/workspace';
import { GitLabApiError } from '@/shared/api/gitlab/client';
import type {
  GitLabMergeRequestDC,
  GitLabProjectDC,
} from '@/shared/api/gitlab/data-contracts';
import { getMergeRequestDetail } from '@/shared/api/gitlab/endpoints/merge-requests/get-merge-request-detail';
import { seedMergeRequestDetail } from '@/shared/api/gitlab/queries/merge-requests/cache';
import { mergeRequestDetailKey } from '@/shared/api/gitlab/queries/merge-requests/detail-key';
import { gitlabProjectKey } from '@/shared/api/gitlab/queries/projects/cache';
import { parseBlobLocation } from '@/shared/lib/gitlab/links/blob';
import { parseCommitLocation } from '@/shared/lib/gitlab/links/commits/commit';
import {
  parseEnvironmentLocation,
  parseEnvironmentsLocation,
} from '@/shared/lib/gitlab/links/environments/environment';
import { parseIssueLocation } from '@/shared/lib/gitlab/links/issue';
import { parseMergeRequestsLocation } from '@/shared/lib/gitlab/links/merge-request';
import {
  parsePipelineLocation,
  parsePipelinesLocation,
} from '@/shared/lib/gitlab/links/pipeline';
import { parseProjectLocation } from '@/shared/lib/gitlab/links/project';
import type { MessageKey } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import { isOnline } from '@/shared/lib/query/connectivity';
import { readSavedQuery } from '@/shared/lib/query/read-saved-query';
import { isTransportError } from '@/shared/lib/query/transport-error';
import { gitlabFilesSource } from '@/shared/lib/repository-files/gitlab';
import { repositoryFilesKey } from '@/shared/lib/repository-files/queries';
import { groupMergeRequestTarget } from './group-merge-requests';
import { resolveBlobTarget } from './resolve-blob-target';
import { withLinkTimeout } from './with-link-timeout';

const fileLineQuery = (blob: ReturnType<typeof parseBlobLocation>) =>
  blob?.lines ? `L${blob.lines.start}-${blob.lines.end}` : null;

async function loadLinkedMergeRequest(
  { connection, projectPath, iid }: ReturnType<typeof resolveMergeRequestLink>,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  let transportError: unknown;
  if (isOnline()) {
    try {
      const mr = await withLinkTimeout(signal, (request) =>
        getMergeRequestDetail(connection, projectPath, iid, request),
      );
      signal.throwIfAborted();
      if (!mr.project_id || mr.iid !== iid)
        throw new LocalizedError(
          'navigation.gitlabReturnedIncompleteMergeRequestData',
        );
      seedMergeRequestDetail(connection, mr.project_id, mr);
      return { projectId: mr.project_id, title: mr.title };
    } catch (error) {
      signal.throwIfAborted();
      if (!isTransportError(error)) throw error;
      transportError = error;
    }
  }
  const project = readSavedQuery<GitLabProjectDC>(
    gitlabProjectKey(connection, projectPath),
  );
  const mr =
    project &&
    readSavedQuery<GitLabMergeRequestDC>(
      mergeRequestDetailKey(connection, project.id, iid),
    );
  if (!mr?.project_id || mr.project_id !== project?.id || mr.iid !== iid) {
    if (isOnline() && transportError) throw transportError;
    throw new LocalizedError('connection.offline');
  }
  return { projectId: mr.project_id, title: mr.title };
}

function refreshLinkedFile(
  { connection, project }: Awaited<ReturnType<typeof resolveProjectTarget>>,
  { branch, file }: Awaited<ReturnType<typeof resolveBlobTarget>>,
) {
  // Reopening the same link doesn't remount the file viewer.
  if (!branch || !isOnline()) return;
  const source = gitlabFilesSource(connection, project.id);
  const queryKey = repositoryFilesKey(source, 'file', branch, file);
  void queryClient.invalidateQueries(
    { queryKey, exact: true },
    { cancelRefetch: false },
  );
}

export async function openGitLabLink(
  workspace: Workspace,
  link: string,
  signal: AbortSignal,
  beforeNavigate?: () => void,
) {
  if (signal.aborted) return;
  const group = groupMergeRequestTarget(workspace, link);
  if (group) {
    beforeNavigate?.();
    workspace.navigation.mergeRequests.rememberReviewPosition();
    await workspace.routes.group.open(
      { groupPath: group.groupPath },
      { mergeQuery: false, query: group.query },
    );
    return;
  }
  return openProjectLink(workspace, link, signal, beforeNavigate);
}

async function openProjectLink(
  workspace: Workspace,
  link: string,
  signal: AbortSignal,
  beforeNavigate?: () => void,
) {
  const pipeline = parsePipelineLocation(link);
  const pipelines = pipeline ?? parsePipelinesLocation(link);
  const environment = parseEnvironmentLocation(link);
  const environments = parseEnvironmentsLocation(link);
  const mergeRequests = parseMergeRequestsLocation(link);
  const issue = parseIssueLocation(link);
  const blob = parseBlobLocation(link);
  const commit = parseCommitLocation(link);
  const project =
    issue ??
    pipelines ??
    environment ??
    environments ??
    mergeRequests ??
    blob ??
    commit ??
    parseProjectLocation(link);
  const projectError = getProjectLinkError(
    Boolean(pipelines),
    Boolean(blob),
    Boolean(environment || environments),
  );
  const { settings } = workspace.stores;
  try {
    if (project) {
      const { target, file } = await withLinkTimeout(
        signal,
        async (request) => {
          const target = await resolveProjectTarget(
            workspace,
            project,
            request,
          );
          const file = blob
            ? await resolveBlobTarget(
                target.connection,
                target.project.id,
                blob,
                request,
              )
            : undefined;
          return { target, file };
        },
      );
      if (signal.aborted) return;
      beforeNavigate?.();
      workspace.navigation.mergeRequests.rememberReviewPosition();
      const connectionId = target.connection.id;
      const params = { projectId: String(target.project.id) };
      if (file) {
        refreshLinkedFile(target, file);
        await workspace.routes.files.open(params, {
          mergeQuery: false,
          query: {
            ...accountQuery(connectionId),
            ...file,
            lines: fileLineQuery(blob),
            anchor: blob?.anchor,
          },
        });
      } else if (issue) {
        workspace.navigation.issues.open(
          target.project.id,
          issue.iid,
          undefined,
          connectionId,
        );
      } else if (environment) {
        await workspace.routes.environment.open(
          { ...params, environmentId: String(environment.id) },
          { mergeQuery: false, query: accountQuery(connectionId) },
        );
      } else if (environments) {
        const { scope, search, folder, page } = environments;
        await workspace.routes.environments.open(params, {
          mergeQuery: false,
          query: { ...accountQuery(connectionId), scope, search, folder, page },
        });
      } else if (mergeRequests) {
        const { state, search, author, filters } = mergeRequests;
        await workspace.routes.mergeRequests.open(params, {
          mergeQuery: false,
          query: {
            ...accountQuery(connectionId),
            state,
            q: search,
            author,
            ...filters,
          },
        });
      } else if (pipelines) {
        await workspace.routes.pipelines.open(params, {
          mergeQuery: false,
          query: {
            ...accountQuery(connectionId),
            pipeline: pipeline ? String(pipeline.id) : null,
          },
        });
      } else if (commit) {
        await workspace.routes.projectResource.open(
          { ...params, resource: 'commit', value: commit.sha },
          { mergeQuery: false, query: accountQuery(connectionId) },
        );
      } else {
        await workspace.routes.repository.open(params, {
          mergeQuery: false,
          query: accountQuery(connectionId),
        });
      }
      return;
    }

    const target = resolveMergeRequestLink(
      link,
      settings.connections,
      settings.activeId,
    );
    const { connection, projectPath, iid } = target;
    const mr = await loadLinkedMergeRequest(target, signal);
    if (signal.aborted) return;
    beforeNavigate?.();
    workspace.navigation.mergeRequests.open(
      connection.id,
      { id: mr.projectId, path_with_namespace: projectPath },
      iid,
      mr.title,
    );
  } catch (error) {
    if (signal.aborted) return;
    throw localizeLinkError(error, project ? projectError : undefined);
  }
}

function localizeLinkError(error: unknown, projectError?: MessageKey) {
  if (error instanceof Error && error.name === 'TimeoutError')
    return new LocalizedError('navigation.gitlabLinkTimedOut');
  if (
    projectError &&
    (error instanceof GitLabApiError || error instanceof TypeError)
  ) {
    return new LocalizedError(projectError);
  }
  if (error instanceof TypeError || isTransportError(error)) {
    return new LocalizedError(
      'navigation.couldNotReachGitlabCheckYourConnection',
    );
  }
  if (error instanceof GitLabApiError) {
    return new LocalizedError('navigation.couldNotOpenTheMergeRequestHttp', {
      v1: error.status,
    });
  }
  return error;
}

function getProjectLinkError(
  pipeline: boolean,
  blob: boolean,
  environment: boolean,
): MessageKey {
  if (pipeline) return 'pipelines.couldNotLoadThePipeline';
  if (blob) return 'files.couldNotLoadTheFileContents';
  if (environment) return 'environments.loadError';
  return 'repository.couldNotLoadTheRepository';
}
