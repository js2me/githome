import { fetchCachedProject } from '@/shared/api/gitlab/queries/projects/cache';
import { resolveGitlabProjectLink } from '@/shared/lib/gitlab/connection/resolve-project-link';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { Workspace } from '../workspace';

export async function resolveProjectTarget(
  { stores: { settings } }: Workspace,
  location: { origin: string; path: string },
  signal: AbortSignal,
) {
  const { connection, projectPath } = resolveGitlabProjectLink(
    location,
    settings.connections,
    settings.activeId,
  );
  const project = await fetchCachedProject(connection, projectPath, signal);
  if (!Number.isSafeInteger(project.id) || project.id < 1) {
    throw new LocalizedError('repository.couldNotLoadTheRepository');
  }
  return { connection, project };
}
