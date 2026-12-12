import {
  copyScope,
  type LocalCopiesContext,
  LocalCopyUiError,
  unwrapLocal,
} from '@/features/local-copies/model/context';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';
import { fetchCachedProject } from '@/shared/api/gitlab/queries/projects/cache';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';

import { localCloningApi } from '@/shared/lib/local-copies/platform';

export async function cloneLocalProject(
  context: LocalCopiesContext,
  signal: AbortSignal,
  request?: GitLabMergeRequestDC,
) {
  const api = localCloningApi();
  if (!api) return null;
  const { connection, project } = context;
  if (request?.source_project_id === null)
    throw new LocalCopyUiError('localCopies.cloneFailed');
  const sourceId = request?.source_project_id;
  const source =
    sourceId && sourceId !== project.id
      ? await fetchCachedProject(connection, sourceId, signal)
      : project;
  signal.throwIfAborted();
  return unwrapLocal(
    await api.clone({
      ...copyScope(context),
      gitlabUrl: normalizeGitlabBaseUrl(connection.gitlabUrl),
      token: connection.gitToken,
      projectPath: source.path_with_namespace,
      ...(request && {
        mergeRequest: { branch: request.source_branch, iid: request.iid },
      }),
    }),
  );
}
