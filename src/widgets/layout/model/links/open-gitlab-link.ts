import { resolveMergeRequestLink } from '@/features/merge-requests';
import type { Workspace } from '@/features/workspace-navigation';
import { gitlabApi } from '@/shared/api/gitlab';
import { GitLabApiError } from '@/shared/api/gitlab/client';
import { seedMergeRequestDetail } from '@/shared/api/gitlab/queries/merge-requests/cache';
import { parseBlobLocation } from '@/shared/lib/gitlab/links/blob';
import { parseIssueLocation } from '@/shared/lib/gitlab/links/issue';
import { parsePipelineLocation } from '@/shared/lib/gitlab/links/pipeline';
import { parseProjectLocation } from '@/shared/lib/gitlab/links/project';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import { resolveProjectTarget } from './open-project';
import { resolveBlobTarget } from './resolve-blob-target';

const fileLineQuery = (blob: ReturnType<typeof parseBlobLocation>) =>
  blob?.lines ? `L${blob.lines.start}-${blob.lines.end}` : null;

export async function openGitLabLink(
  workspace: Workspace,
  link: string,
  signal: AbortSignal,
  beforeNavigate?: () => void,
) {
  const pipeline = parsePipelineLocation(link);
  const issue = parseIssueLocation(link);
  const blob = parseBlobLocation(link);
  const project = issue ?? pipeline ?? blob ?? parseProjectLocation(link);
  const projectError = pipeline
    ? 'pipelines.couldNotLoadThePipeline'
    : blob
      ? 'files.couldNotLoadTheFileContents'
      : 'repository.couldNotLoadTheRepository';
  const { settings, repository } = workspace.stores;
  try {
    if (project) {
      const target = await resolveProjectTarget(workspace, project, signal);
      const file = blob
        ? await resolveBlobTarget(
            target.connection,
            target.project.id,
            blob,
            signal,
          )
        : undefined;
      if (signal.aborted) return;
      beforeNavigate?.();
      workspace.navigation.mergeRequests.rememberReviewPosition();
      const connectionId = target.connection.id;
      repository.setProject(target.project, connectionId);
      const params = { projectId: String(target.project.id) };
      if (file) {
        await workspace.routes.files.open(params, {
          mergeQuery: false,
          query: {
            ...accountQuery(connectionId),
            ...file,
            lines: fileLineQuery(blob),
          },
        });
      } else if (issue) {
        workspace.navigation.issues.open(
          target.project.id,
          issue.iid,
          undefined,
          connectionId,
        );
      } else if (pipeline) {
        await workspace.routes.pipelines.open(params, {
          mergeQuery: false,
          query: {
            ...accountQuery(connectionId),
            pipeline: String(pipeline.id),
          },
        });
      } else {
        await workspace.routes.repository.open(params, {
          mergeQuery: false,
          query: accountQuery(connectionId),
        });
      }
      return;
    }

    const { connection, projectPath, iid } = resolveMergeRequestLink(
      link,
      settings.connections,
      settings.activeId,
    );
    const mr = await gitlabApi.getMergeRequestDetail(
      connection,
      projectPath,
      iid,
      signal,
    );
    if (signal.aborted) return;
    if (!mr.project_id || mr.iid !== iid) {
      throw new LocalizedError(
        'navigation.gitlabReturnedIncompleteMergeRequestData',
      );
    }
    seedMergeRequestDetail(connection, mr.project_id, mr);
    beforeNavigate?.();
    workspace.navigation.mergeRequests.open(
      connection.id,
      { id: mr.project_id, path_with_namespace: projectPath },
      iid,
      mr.title,
    );
  } catch (error) {
    if (signal.aborted) return;
    if (
      project &&
      (error instanceof GitLabApiError || error instanceof TypeError)
    ) {
      throw new LocalizedError(projectError);
    }
    if (error instanceof GitLabApiError) {
      throw new LocalizedError('navigation.couldNotOpenTheMergeRequestHttp', {
        v1: error.status,
      });
    }
    if (error instanceof TypeError) {
      throw new LocalizedError(
        'navigation.couldNotReachGitlabCheckYourConnection',
      );
    }
    throw error;
  }
}
